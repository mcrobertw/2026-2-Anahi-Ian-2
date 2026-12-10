  import { initializeApp } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js";
  import { getAuth } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-auth.js";
  import { getFirestore } from "https://www.gstatic.com/firebasejs/13.3.0/firebase-firestore.js";

  const firebaseConfig = {

  apiKey: "AIzaSyBzrn_tF45H8upvddtVKfGosCXsjsJ-dPM",

  authDomain: "feriaviva-7de03.firebaseapp.com",

  projectId: "feriaviva-7de03",

  storageBucket: "feriaviva-7de03.firebasestorage.app",

  messagingSenderId: "817213339126",

  appId: "1:817213339126:web:ae03b4f0f95d18df2fc3d7",

  measurementId: "G-GHHLDZW0QZ"

};


  const app = initializeApp(firebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);

export { app, auth, db };