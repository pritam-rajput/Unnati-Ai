// Login nahi kiya to login page par bhejo
let loggedIn = false;
try { loggedIn = localStorage.getItem("loggedIn") === "yes"; } catch (e) {}
if (!loggedIn) location.replace("login.html");

async function logout() {
  try {
    localStorage.removeItem("loggedIn");
    localStorage.removeItem("profile");
    localStorage.removeItem("username");
  } catch (e) {}
  try { await window.puter.auth.signOut(); } catch (e) {}
  location.replace("login.html");
}
