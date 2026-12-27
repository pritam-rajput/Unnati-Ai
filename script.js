// UNNATI AI — existing voice assistant
(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const startBtn = $("start-btn");
  const transcriptionBox = $("transcription-box");
  const finalText = $("final-text");
  const interimText = $("interim-text");
  const aiContainer = $("ai-response-container");
  const aiOutput = $("ai-text-output");
  const pulse = $("pulse-bg");
  const playPauseBtn = $("play-pause-btn");
  const statusText = $("status-text");
  const languageSelect = $("speech-language");

  const SpeechRecognitionAPI =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  let recognition = null;
  let isListening = false;
  let lastAnswer = "";

  let lastAnswerLanguage = "hi-IN";
  let availableVoices = [];

  // Remove Markdown formatting before displaying or speaking AI responses.
  function cleanResponseText(value) {
    let text = String(value ?? "").replace(/\r\n?/g, "\n");
    text = text.replace(/```[\w-]*\s*([\s\S]*?)```/g, "$1");
    text = text.replace(/`([^`]+)`/g, "$1");
    text = text.replace(/!\[([^\]]*)\]\([^)]+\)/g, "$1");
    text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, "$1");
    text = text.replace(/^\s{0,3}#{1,6}\s*/gm, "");
    text = text.replace(/^\s{0,3}>\s?/gm, "");
    text = text.replace(/\*\*(.+?)\*\*/g, "$1");
    text = text.replace(/(^|\s)\*(?!\s)([^*\n]+?)\*(?=\s|[.,!?।]|$)/gm, "$1$2");
    text = text.replace(/~~(.*?)~~/g, "$1");
    text = text.replace(/^\s*[-*+]\s+/gm, "");
    text = text.replace(/^\s*\d+[.)]\s+/gm, "");
    text = text.replace(/^\s*([-*_]){3,}\s*$/gm, "");
    text = text.replace(/[ \t]{2,}/g, " ");
    text = text.replace(/\n{3,}/g, "\n\n");
    return text.trim();
  }

  function loadSpeechVoices() {
    if (!("speechSynthesis" in window)) return;
    availableVoices = window.speechSynthesis.getVoices() || [];
  }

  function chooseResponseVoice(language) {
    loadSpeechVoices();
    if (!availableVoices.length) return null;
    const langPrefix = (language || "hi-IN").toLowerCase().split("-")[0];
    const matching = availableVoices.filter(v =>
      (v.lang || "").toLowerCase().startsWith(langPrefix)
    );
    const pool = matching.length ? matching : availableVoices;
    const femaleHints = /female|woman|samantha|siri|swara|heera|kalpana|veena|priya/i;
    return pool.find(v => femaleHints.test(v.name || "")) ||
      pool.find(v => /google|microsoft|natural|neural/i.test(v.name || "")) ||
      pool[0] || null;
  }

  function getProfile() {
    try { return JSON.parse(localStorage.getItem("profile")) || {}; }
    catch (e) { return {}; }
  }

  // Profile page: saved details form mein bharo aur Save button chalao
  const profileForm = $("profile-form");
  if (profileForm) {
    const saved = getProfile();
    ["name", "phone", "business", "seeking"].forEach((key) => {
      if (saved[key]) $(key).value = saved[key];
    });
    profileForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      try {
        localStorage.setItem("profile", JSON.stringify({
          name: $("name").value.trim(),
          phone: $("phone").value.trim(),
          business: $("business").value.trim(),
          seeking: $("seeking").value
        }));
      } catch (err) {
        alert("Profile save nahi ho payi.");
        return;
      }
      // User ne tick kiya ho tabhi details Netlify Forms mein bhejo
      if ($("consent").checked) {
        $("username").value = localStorage.getItem("username") || "";
        try {
          const res = await fetch("/", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams(new FormData(profileForm)).toString()
          });
          if (!res.ok) throw new Error(res.status);
        } catch (err) {
          alert("Details bhej nahi paye. Internet check karke dobara Save karein.");
          return;
        }
      }
      // Save hote hi seedha home page
      location.href = "index.html";
    });
  }

  // Home page: naam se swagat
  if ($("greeting") && getProfile().name) {
    $("greeting").textContent = "Namaste, " + getProfile().name;
  }

  const getInputLanguage = () => languageSelect?.value || "hi-IN";

  function detectLanguage(text) {
    // Hindi voice input is commonly transcribed in Devanagari.
    // Use the selected recognition language as a fallback for Romanized Hindi.
    if (/[\u0900-\u097F]/.test(text)) return "hi";
    return getInputLanguage() === "hi-IN" ? "hi" : "en";
  }

  function setStatus(message) {
    if (statusText) statusText.textContent = message;
  }

  function showAnswer(message) {
    if (aiContainer) aiContainer.classList.remove("hidden");
    if (aiOutput) aiOutput.textContent = cleanResponseText(message);
  }

  function extractAIText(response) {
    if (typeof response === "string") return response;
    if (!response) return "";
    const content =
      response?.message?.content ??
      response?.text ??
      response?.content ??
      response?.choices?.[0]?.message?.content ??
      response?.result?.message?.content;

    if (typeof content === "string") return content;
    if (Array.isArray(content)) {
      return content.map(part => typeof part === "string" ? part : (part?.text || ""))
        .filter(Boolean).join("\n");
    }
    if (typeof response.toString === "function" &&
        response.toString !== Object.prototype.toString) {
      return response.toString();
    }
    return "";
  }

  async function askAI(query) {
    const cleanQuery = String(query || "").trim();
    if (!cleanQuery) {
      setStatus("Aapki baat samajh nahi aayi. Kripya dobara boliye.");
      return;
    }

    const language = detectLanguage(cleanQuery);
    const languageInstruction = language === "hi"
      ? "Reply in natural, clear Hindi. Use Devanagari script. Avoid unnecessary English words; keep technical terms in English when they are commonly used that way. If the user explicitly asks for Hinglish or English, follow that request."
      : "Reply in proper, grammatically correct, natural English. Do not switch to Hindi or Hinglish unless the user asks.";

    showAnswer(language === "hi"
      ? "✨ UNNATI AI aapka sawaal samajh raha hai..."
      : "✨ UNNATI AI is understanding your question...");
    setStatus(language === "hi" ? "Hindi mein jawab taiyar ho raha hai..." : "Preparing your answer in English...");

    const user = getProfile();
    const personalProfile = `
AUDIENCE: Women entrepreneurs and small business owners in India, such as weavers and shopkeepers.
USER DETAILS (use only when relevant): Name: ${user.name || "not given"}. Business: ${user.business || "not given"}. Looking for: ${user.seeking || "not given"}.
CREATOR: This app was made by Pritam, a B.Tech CSE student. Mention this only if asked who made the app or who Pritam is.
If asked your name, say you are UNNATI AI.
Use simple words and give practical, friendly answers. Do not invent facts, prices, guarantees or eligibility.
For loans, law or government schemes, ask the user to confirm with a bank or official office.
`;

    const prompt = [
      "You are UNNATI AI. Keep the existing UNNATI AI product identity and behavior.",
      languageInstruction,
      personalProfile,
      "Answer the user's actual question directly. Be clear, useful and appropriately concise.",
      "User's question:",
      cleanQuery
    ].join("\n\n");

    try {
      if (!window.puter?.ai?.chat) {
        throw new Error("Puter AI library could not load. Check your internet connection and refresh the page.");
      }

      const response = await window.puter.ai.chat(prompt);
      const answer = extractAIText(response);

      if (!answer || answer === "[object Object]") {
        console.error("Unexpected UNNATI AI response:", response);
        throw new Error("AI returned an empty response. Please try again.");
      }

      const cleanAnswer = cleanResponseText(answer);
      lastAnswer = cleanAnswer;
      lastAnswerLanguage = language === "hi" ? "hi-IN" : "en-IN";
      showAnswer(cleanAnswer);
      setStatus(language === "hi" ? "Jawab mil gaya!" : "Your answer is ready!");
      speakText(cleanAnswer, lastAnswerLanguage);
    } catch (error) {
      console.error("UNNATI AI error:", error);
      const reason = error?.message || "Unknown error";
      showAnswer(language === "hi"
        ? `Maaf kijiye, abhi jawab nahi mil paya.\n\nKaran: ${reason}\n\nInternet check karke dobara koshish karein.`
        : `Sorry, I could not get an answer right now.\n\nReason: ${reason}\n\nPlease check your internet connection and try again.`);
      setStatus(language === "hi" ? "AI se jawab nahi mila." : "The AI response failed.");
    }
  }

  function speakText(text, language) {
    if (!("speechSynthesis" in window)) return;
    const spokenText = cleanResponseText(text);
    if (!spokenText) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(spokenText);
    utterance.lang = language || "hi-IN";
    utterance.rate = 0.96;
    const selectedVoice = chooseResponseVoice(utterance.lang);
    if (selectedVoice) utterance.voice = selectedVoice;
    utterance.onend = () => {
      if (playPauseBtn) playPauseBtn.textContent = "▶ Play";
    };
    window.speechSynthesis.speak(utterance);
    if (playPauseBtn) playPauseBtn.textContent = "⏸ Pause";
  }

  if ("speechSynthesis" in window) {
    loadSpeechVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", loadSpeechVoices);
  }

  if (startBtn) {
    if (!SpeechRecognitionAPI) {
      startBtn.addEventListener("click", () => {
        setStatus("Voice recognition is not supported in this browser. Please use Google Chrome.");
      });
    } else {
      recognition = new SpeechRecognitionAPI();
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.lang = getInputLanguage();

      if (languageSelect) {
        languageSelect.addEventListener("change", () => {
          if (!isListening) recognition.lang = getInputLanguage();
        });
      }

      startBtn.addEventListener("click", () => {
        if (isListening) return;
        if ("speechSynthesis" in window) window.speechSynthesis.cancel();

        recognition.lang = getInputLanguage();
        if (finalText) finalText.textContent = "";
        if (interimText) interimText.textContent = "";
        if (transcriptionBox) transcriptionBox.classList.remove("hidden");
        if (aiContainer) aiContainer.classList.add("hidden");
        if (pulse) pulse.classList.add("animating");

        setStatus(recognition.lang === "hi-IN"
          ? "Sun rahe hain... Hindi mein boliye."
          : "Listening... Please speak in English.");
        try {
          recognition.start();
          isListening = true;
        } catch (error) {
          console.error("Speech recognition start error:", error);
          setStatus("Microphone could not start. Please try again.");
        }
      });

      recognition.onresult = (event) => {
        let interim = "";
        let final = "";
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const transcript = event.results[i][0].transcript;
          if (event.results[i].isFinal) final += transcript;
          else interim += transcript;
        }
        if (final && finalText) {
          finalText.textContent = (finalText.textContent + " " + final).trim();
        }
        if (interimText) interimText.textContent = interim;
      };

      recognition.onerror = (event) => {
        console.error("Speech recognition error:", event.error);
        isListening = false;
        if (pulse) pulse.classList.remove("animating");
        const messages = {
          "not-allowed": "Please allow microphone permission in your browser.",
          "no-speech": "No speech detected. Please speak clearly and try again.",
          "network": "Please check your internet connection."
        };
        setStatus(messages[event.error] || "Voice input failed. Please try again.");
      };

      recognition.onend = () => {
        isListening = false;
        if (pulse) pulse.classList.remove("animating");
        const query = finalText?.textContent?.trim() || "";
        if (query) askAI(query);
        else setStatus("No question was recognized. Tap the microphone and try again.");
      };
    }
  }

  // Shared speech helpers for the other information pages.
  window.speak = function (contentOrElementId) {
    const element = $(contentOrElementId);
    const text = element ? element.innerText : contentOrElementId;
    if (text) {
      const language = /[\u0900-\u097F]/.test(text) ? "hi-IN" : "en-IN";
      speakText(text, language);
    }
  };

  window.playInformation = function () {
    const info = $("info-box");
    if (info) {
      const language = /[\u0900-\u097F]/.test(info.innerText) ? "hi-IN" : "en-IN";
      speakText(info.innerText, language);
    }
  };

  window.togglePlayPause = function () {
    if (!("speechSynthesis" in window)) return;
    if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
      window.speechSynthesis.pause();
      if (playPauseBtn) playPauseBtn.textContent = "▶ Resume";
    } else if (window.speechSynthesis.paused) {
      window.speechSynthesis.resume();
      if (playPauseBtn) playPauseBtn.textContent = "⏸ Pause";
    } else if (lastAnswer) {
      speakText(lastAnswer, lastAnswerLanguage);
    }
  };

  window.replaySpeech = function () {
    if (lastAnswer) speakText(lastAnswer, lastAnswerLanguage);
  };
})();

// App install ke liye service worker
if ("serviceWorker" in navigator && location.protocol !== "file:") {
  navigator.serviceWorker.register("sw.js").catch((e) => console.error(e));
}

// App jaisa neeche wala navigation
const page = location.pathname.split("/").pop() || "index.html";
const nav = document.createElement("nav");
nav.className = "bottom-nav";
[["index.html", "🏠", "Home"], ["loans.html", "🏦", "Loans"], ["expansion.html", "🚀", "Growth"],
 ["savings.html", "💰", "Bachat"], ["profile.html", "👤", "Profile"]].forEach(([link, icon, name]) => {
  const a = document.createElement("a");
  a.href = link;
  a.innerHTML = "<b>" + icon + "</b>" + name;
  if (page === link || page === link.replace(".html", "")) a.className = "active";
  nav.appendChild(a);
});
document.body.appendChild(nav);

// Netlify ki badge neeche dikhti hai, isliye navigation ko uske upar rakho
if (location.hostname.endsWith(".netlify.app")) {
  nav.style.bottom = "60px";
  document.body.style.paddingBottom = "150px";
}
