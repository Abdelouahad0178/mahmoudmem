// =====================================
// CONFIG FIREBASE
// =====================================
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import {
  getFirestore,
  collection,
  getDocs,
  query,
  orderBy,
} from "https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js";

// ⚠️ Même config que ton autre projet (MAHMOUD / salle de sport)
const firebaseConfig = {
  apiKey: "AIzaSyDxQ9bBoG1LD4uGs4ylRZXiptKqzdhpgnQ",
  authDomain: "sallesporti.firebaseapp.com",
  projectId: "sallesporti",
  storageBucket: "sallesporti.firebasestorage.app",
  messagingSenderId: "624775446517",
  appId: "1:624775446517:web:4a959d3467c92bff686abc",
  measurementId: "G-DDZPLJQL3G",
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// =====================================
// VARIABLES GLOBALES
// =====================================
let sports = [];
let members = [];
let classes = [];
let payments = [];
let dataLoaded = false;

// =====================================
// UTILS
// =====================================
function $(id) {
  return document.getElementById(id);
}

function showAlert(message, type = "success") {
  const container = $("alertContainer");
  if (!container) return;
  const div = document.createElement("div");
  div.className = `alert alert-${type}`;
  div.textContent = message;
  container.innerHTML = "";
  container.appendChild(div);
  setTimeout(() => {
    if (container.contains(div)) {
      div.remove();
    }
  }, 4000);
}

function getCurrentMonthKey() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
}

function getStatusText(status) {
  const map = {
    paid: "Payé",
    pending: "En attente",
    overdue: "En retard",
  };
  return map[status] || status || "";
}

function getMethodText(method) {
  const map = {
    cash: "Espèces",
    card: "Carte bancaire",
    transfer: "Virement",
    check: "Chèque",
  };
  return map[method] || method || "";
}

// Prix de l’abonnement du membre (selon son sport)
function getMemberPrice(memberId) {
  const member = members.find((m) => m.id === memberId);
  if (!member) return 0;
  const sportObj = sports.find((s) => s.name === member.sport);
  if (!sportObj) return 0;
  const price = Number(sportObj.price || 0);
  return Number.isFinite(price) ? price : 0;
}

// Balance d’un membre pour un mois donné
// 🔹 price  = frais mensuel
// 🔹 paid   = avance du mois (somme des paiements "paid" sur ce mois)
// 🔹 remaining = frais - avance (jamais négatif)
function getMemberMonthBalance(memberId, month) {
  const price = getMemberPrice(memberId);

  const paid = payments
    .filter(
      (p) => p.memberId === memberId && p.month === month && p.status === "paid"
    )
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const remaining = Math.max(price - paid, 0);

  return {
    price,
    paid,
    remaining,
  };
}

// Statut global du membre (selon mois courant)
function getPaymentStatus(memberId) {
  const monthKey = getCurrentMonthKey();
  const balance = getMemberMonthBalance(memberId, monthKey);

  if (balance.price === 0) {
    return { status: "pending" };
  }
  if (balance.remaining <= 0) {
    return { status: "paid" };
  }
  return { status: "pending" };
}

// =====================================
// CHARGEMENT DONNÉES
// =====================================
async function loadAllData() {
  if (dataLoaded) return;
  const loading = $("globalLoading");
  if (loading) loading.style.display = "block";

  try {
    // sports
    const sportsSnap = await getDocs(collection(db, "sports"));
    sports = [];
    sportsSnap.forEach((d) => sports.push({ id: d.id, ...d.data() }));

    // members
    const membersSnap = await getDocs(collection(db, "members"));
    members = [];
    membersSnap.forEach((d) => members.push({ id: d.id, ...d.data() }));

    // classes
    const classesSnap = await getDocs(collection(db, "classes"));
    classes = [];
    classesSnap.forEach((d) => classes.push({ id: d.id, ...d.data() }));

    // payments (ordonnés par date desc)
    const paymentsSnap = await getDocs(
      query(collection(db, "payments"), orderBy("date", "desc"))
    );
    payments = [];
    paymentsSnap.forEach((d) => payments.push({ id: d.id, ...d.data() }));

    dataLoaded = true;
  } catch (err) {
    console.error(err);
    showAlert(
      "Erreur lors du chargement des données Firestore. Vérifiez les règles / CORS.",
      "error"
    );
  } finally {
    if (loading) loading.style.display = "none";
  }
}

// =====================================
// RENDU DU SUIVI MEMBRE
// =====================================
function renderMemberDetail(member) {
  const resultSection = $("memberResult");
  const infoDiv = $("memberInfo");
  const summaryDiv = $("memberMonthSummary");
  const paymentsDiv = $("memberPayments");
  const classesDiv = $("memberClasses");

  if (!resultSection || !infoDiv || !summaryDiv || !paymentsDiv || !classesDiv) {
    return;
  }

  resultSection.style.display = "block";

  const monthKey = getCurrentMonthKey();
  const currentMonthLabel = new Date(
    monthKey + "-01"
  ).toLocaleDateString("fr-FR", { month: "long", year: "numeric" });

  const balance = getMemberMonthBalance(member.id, monthKey);
  const statusInfo = getPaymentStatus(member.id);
  const statusText = getStatusText(statusInfo.status);

  const memberPayments = payments
    .filter((p) => p.memberId === member.id)
    .slice()
    .sort((a, b) => {
      const da = a.date ? new Date(a.date).getTime() : 0;
      const db = b.date ? new Date(b.date).getTime() : 0;
      return db - da;
    });

  const memberClasses = classes.filter(
    (c) => (c.sport || "") === (member.sport || "")
  );

  // Infos de base (sans email, avec code membre)
  infoDiv.innerHTML = `
    <h3>👤 Informations du membre</h3>
    <p><strong>Code membre :</strong> ${member.code || "N/A"}</p>
    <p><strong>Nom :</strong> ${member.name || "N/A"}</p>
    <p><strong>Téléphone :</strong> ${member.phone || "N/A"}</p>
    <p><strong>Sport :</strong> ${member.sport || "N/A"}</p>
    <p><strong>Âge :</strong> ${member.age ?? "N/A"} ans</p>
    <p><strong>Date d'inscription :</strong> ${
      member.joinDate
        ? new Date(member.joinDate).toLocaleDateString("fr-FR")
        : "N/A"
    }</p>
    <p><strong>Statut global :</strong>
      <span class="status-badge status-${statusInfo.status}">
        ${statusText}
      </span>
    </p>
  `;

  // Résumé du mois courant (frais - avance = solde)
  summaryDiv.innerHTML = `
    <h3>📅 Situation pour ${currentMonthLabel}</h3>
    <p><strong>Frais mensuels (abonnement) :</strong> ${balance.price.toFixed(
      2
    )} MAD</p>
    <p><strong>Avance payée ce mois :</strong> ${balance.paid.toFixed(
      2
    )} MAD</p>
    <p><strong>Solde à payer ce mois (frais - avance) :</strong> 
      <span class="big-red">
        ${balance.remaining.toFixed(2)} MAD
      </span>
    </p>
  `;

  // Historique des paiements
  let paymentsHtml = "";
  if (!memberPayments.length) {
    paymentsHtml = `<p style="color:#6b7280;">Aucun paiement enregistré pour ce membre.</p>`;
  } else {
    paymentsHtml = `
      <div class="table-wrapper">
        <table>
          <thead>
            <tr>
              <th>Mois</th>
              <th>Montant</th>
              <th>Méthode</th>
              <th>Référence</th>
              <th>Date</th>
              <th>Statut</th>
            </tr>
          </thead>
          <tbody>
            ${memberPayments
              .map((p) => {
                const monthLabel = p.month
                  ? new Date(p.month + "-01").toLocaleDateString("fr-FR", {
                      month: "long",
                      year: "numeric",
                    })
                  : "";
                const dateLabel = p.date
                  ? new Date(p.date).toLocaleDateString("fr-FR")
                  : "";
                const methodText = getMethodText(p.method);
                const statusLabel = getStatusText(p.status);
                const amount = Number(p.amount || 0).toFixed(2);

                return `
                  <tr class="status-${p.status || ""}">
                    <td>${monthLabel}</td>
                    <td>${amount} MAD</td>
                    <td>${methodText}</td>
                    <td>${p.reference || "N/A"}</td>
                    <td>${dateLabel}</td>
                    <td>
                      <span class="status-badge status-${p.status || ""}">
                        ${statusLabel}
                      </span>
                    </td>
                  </tr>
                `;
              })
              .join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  paymentsDiv.innerHTML = `
    <h3>💳 Historique des paiements</h3>
    ${paymentsHtml}
  `;

  // Cours liés au sport du membre
  let classesHtml = "";
  if (!memberClasses.length) {
    classesHtml = `<p style="color:#6b7280;">Aucun cours trouvé pour le sport de ce membre.</p>`;
  } else {
    classesHtml = `
      <ul style="list-style:none; padding-left:0; margin-top:8px;">
        ${memberClasses
          .map(
            (c) => `
          <li style="margin-bottom:8px; padding:8px; border-radius:8px; background:rgba(79,70,229,0.05);">
            <strong>${c.name}</strong> — ${c.day || ""} ${c.startTime ||
              ""}-${c.endTime || ""}<br/>
            <small>Instructeur : ${c.instructor || "N/A"} | Capacité : ${
              c.capacity || "N/A"
            }</small>
          </li>
        `
          )
          .join("")}
      </ul>
    `;
  }

  classesDiv.innerHTML = `
    <h3>📚 Cours liés à votre sport (${member.sport || "N/A"})</h3>
    ${classesHtml}
  `;
}

// =====================================
// GESTION DU "MOT DE PASSE" = CODE MEMBRE
// =====================================
async function handleUnlock() {
  const input = $("pinInput");
  const errorEl = $("pinError");
  if (!input) return;

  const rawCode = input.value.trim();
  if (!rawCode) {
    if (errorEl) {
      errorEl.textContent = "Veuillez saisir votre code membre.";
      errorEl.style.display = "block";
    }
    return;
  }

  // Charger les données Firestore
  await loadAllData();

  if (!members.length) {
    if (errorEl) {
      errorEl.textContent =
        "Aucun membre trouvé dans la base de données.";
      errorEl.style.display = "block";
    }
    return;
  }

  // On normalise le code : sans espaces, en MAJUSCULES
  const code = rawCode.replace(/\s+/g, "").toUpperCase();

  // Chercher un membre dont le champ "code" correspond
  const member = members.find((m) => {
    const memberCode = (m.code || "")
      .toString()
      .replace(/\s+/g, "")
      .toUpperCase();
    return memberCode && memberCode === code;
  });

  if (!member) {
    if (errorEl) {
      errorEl.textContent =
        "Code incorrect. Vérifiez votre code ou contactez la salle.";
      errorEl.style.display = "block";
    }
    return;
  }

  // OK → on cache l'erreur et on ouvre l'app
  if (errorEl) errorEl.style.display = "none";
  unlockApp(member);
}

function unlockApp(member) {
  const lockScreen = $("lockScreen");
  const appWrapper = $("appWrapper");

  if (lockScreen) lockScreen.style.display = "none";
  if (appWrapper) appWrapper.style.display = "flex";

  const yearSpan = $("year");
  if (yearSpan) {
    yearSpan.textContent = new Date().getFullYear();
  }

  // Afficher le détail du membre connecté
  renderMemberDetail(member);
}

// 🔚 Bouton Sortir = retour à l'écran de code membre
function handleLogout() {
  const lockScreen = $("lockScreen");
  const appWrapper = $("appWrapper");
  const pinInput = $("pinInput");
  const pinError = $("pinError");
  const resultSection = $("memberResult");
  const alertContainer = $("alertContainer");

  if (appWrapper) appWrapper.style.display = "none";
  if (lockScreen) lockScreen.style.display = "flex";

  // Nettoyage
  if (pinInput) pinInput.value = "";
  if (pinError) pinError.style.display = "none";
  if (resultSection) resultSection.style.display = "none";
  if (alertContainer) alertContainer.innerHTML = "";

  // Remonter en haut de la page
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// =====================================
// INIT DOM
// =====================================
document.addEventListener("DOMContentLoaded", () => {
  const unlockBtn = $("unlockBtn");
  const pinInput = $("pinInput");
  const logoutBtn = $("logoutBtn");

  if (unlockBtn) {
    unlockBtn.addEventListener("click", handleUnlock);
  }

  if (pinInput) {
    pinInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleUnlock();
      }
    });
  }

  if (logoutBtn) {
    logoutBtn.addEventListener("click", handleLogout);
  }
});
// 🔒 Désactiver le clic droit sur toute la page
document.addEventListener('contextmenu', (event) => {
    event.preventDefault();
});

// (optionnel) Bloquer aussi quelques raccourcis courants
document.addEventListener('keydown', (event) => {
    // Ctrl+U (voir le code source), Ctrl+S (enregistrer), Ctrl+P (imprimer)
    if (event.ctrlKey && ['u', 's', 'p'].includes(event.key.toLowerCase())) {
        event.preventDefault();
    }
});
