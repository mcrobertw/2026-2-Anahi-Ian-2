  import { initializeApp } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js";
  import { getAuth } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";
  import { getFirestore } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

  const firebaseConfig = {
    apiKey: "AIzaSyBPMN4GvYm-Me82ckUovQ86htGm9p3EFiQ",
    authDomain: "feriaviva-58991.firebaseapp.com",
    projectId: "feriaviva-58991",
    storageBucket: "feriaviva-58991.firebasestorage.app",
    messagingSenderId: "399810693847",
    appId: "1:399810693847:web:60d79106a637a8fbfbbe92"
  };

  const app = initializeApp(firebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db };