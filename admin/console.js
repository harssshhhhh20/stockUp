const $ = (id) => document.getElementById(id);
let view = "users";
let signedIn = false;
let adminChallenge = null;
try { localStorage.removeItem("stockup.adminToken"); } catch {}

function showError(msg) { $("err").textContent = msg; $("err").classList.remove("hidden"); }
function clearError() { $("err").classList.add("hidden"); }

async function call(path, options = {}) {
  const res = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
    method: options.method || "GET",
    headers: {
      "Content-Type": "application/json",
      "X-StockUp-Admin": "1"
    },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  if (res.status === 204) return null;
  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    // 403 here almost always means "signed in, but not an admin" — worth
    // saying plainly rather than showing a generic failure.

    const error = new Error(json?.errors?.[0]?.message || json?.message || `Request failed (${res.status})`);
    error.status = res.status;
    throw error;
  }
  return json.data;
}

// ---- auth ----
$("step-email").onsubmit = async event => {
  event.preventDefault();
  clearError();
  const email = $("email").value.trim();
  if (!email) return;
  $("send-otp").disabled = true;
  try {
    await call("/api/v1/auth/request-otp", { method: "POST", body: { email } });
    $("step-otp").classList.remove("hidden");
    $("otp").focus();
  } catch (e) { showError(e.message); }
  finally { $("send-otp").disabled = false; }
};

$("step-otp").onsubmit = async event => {
  event.preventDefault();
  clearError();
  $("verify-otp").disabled = true;
  try {
    adminChallenge = await call("/api/v1/admin/session/challenge", {
      method: "POST",
      body: { email: $("email").value.trim(), otp: $("otp").value.trim() }
    });
    $("otp").value = "";
    $("step-email").classList.add("hidden");
    $("step-otp").classList.add("hidden");
    $("step-authenticator").classList.remove("hidden");
    $("authenticator-code").focus();
  } catch (e) { showError(e.message); }
  finally { $("verify-otp").disabled = false; }
};

function resetAdminSignIn() {
  adminChallenge = null;
  $("otp").value = "";
  $("authenticator-code").value = "";
  $("step-email").classList.remove("hidden");
  $("step-otp").classList.add("hidden");
  $("step-authenticator").classList.add("hidden");
}

$("restart-sign-in").onclick = () => {
  resetAdminSignIn();
  clearError();
  $("email").focus();
};

$("step-authenticator").onsubmit = async event => {
  event.preventDefault();
  if (!adminChallenge) return;
  clearError();
  $("verify-authenticator").disabled = true;
  $("restart-sign-in").disabled = true;
  try {
    await call("/api/v1/admin/session", {
      method: "POST",
      body: { challenge: adminChallenge, code: $("authenticator-code").value.trim() }
    });
    resetAdminSignIn();
    await enterConsole();
  } catch (e) {
    $("authenticator-code").select();
    showError(e.message);
  } finally {
    $("verify-authenticator").disabled = false;
    $("restart-sign-in").disabled = false;
  }
};

$("signout").onclick = async () => {
  $("signout").disabled = true;
  try {
    await call("/api/v1/admin/session/logout", { method: "POST" });
    location.reload();
  } catch (error) {
    showError(error.message);
    $("signout").disabled = false;
  }
};
document.querySelector(".skip-link").onclick = event => {
  event.preventDefault();
  $("main").focus();
};

async function enterConsole(resume = false) {
  let email;
  try {
    email = await call("/api/v1/admin/session");
  } catch (error) {
    if (!resume || error.status !== 401) showError(error.message);
    return;
  }
  signedIn = true;
  $("auth").classList.add("hidden");
  $("console").classList.remove("hidden");
  $("signout").classList.remove("hidden");
  $("who").textContent = email || "";
  changeView();
}

const views = ["users", "merchants", "stores", "reservations"];
let pageIndex = 0;
let selectedUser = null;
let loadVersion = 0;
let feedTimer;
const pageSize = 25;
const liveFeed = () => view === "reservations" && $("reservation-mode").value === "live";

function currentView() {
  const name = location.hash.slice(1);
  return views.includes(name) ? name : "users";
}

function changeView() {
  view = currentView();
  pageIndex = 0;
  selectedUser = null;
  document.querySelectorAll(".tab").forEach(tab => {
    tab.setAttribute("aria-current", tab.dataset.view === view ? "page" : "false");
  });
  render();
}

window.addEventListener("hashchange", () => {
  if (!$("console").classList.contains("hidden")) changeView();
});
$("user-search").onsubmit = (event) => { event.preventDefault(); pageIndex = 0; render(); };
$("prev").onclick = () => { pageIndex = Math.max(0, pageIndex - 1); render(); };
$("next").onclick = () => { pageIndex++; render(); };
$("refresh-feed").onclick = () => render();
$("reservation-mode").onchange = $("status").onchange = () => { pageIndex = 0; render(); };
$("back-users").onclick = () => { selectedUser = null; render(); };

function escapeHtml(value) {
  const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(value ?? "").replace(/[&<>"']/g, character => entities[character]);
}

const date = value => value ? escapeHtml(new Date(value).toLocaleDateString()) : "—";
const dateTime = value => value ? escapeHtml(new Date(value).toLocaleString()) : "—";
const readable = value => String(value ?? "").toLowerCase().replaceAll("_", " ");
const rolesLabel = roles => roles?.length ? roles.map(role => role === "ADMIN" ? "Admin" : role === "MERCHANT" ? "Merchant" : "Shopper").join(" · ") : "Setup pending";
const userName = user => [user.firstName, user.lastName].filter(Boolean).join(" ") || "Name not set";
const safeCount = value => Math.max(0, Number(value) || 0);

function statusPill(status) {
  const tone = status === "COMPLETED" || status === "ACTIVE" ? "p-good"
    : ["EXPIRED", "MERCHANT_CANCELLED", "CUSTOMER_CANCELLED", "SUSPENDED"].includes(status) ? "p-bad" : "p-info";
  return `<span class="pill ${tone}">${escapeHtml(readable(status))}</span>`;
}

function tableOf(columns, rows) {
  return `<thead><tr>${columns.map(text => `<th scope="col">${escapeHtml(text)}</th>`).join("")}</tr></thead>
    <tbody>${rows.join("")}</tbody>`;
}

function showPage(page) {
  const pages = page.totalPages || 0;
  $("pagination").classList.toggle("hidden", pages <= 1);
  $("prev").disabled = pageIndex === 0;
  $("next").disabled = pageIndex + 1 >= pages;
  $("page-label").textContent = `Page ${pageIndex + 1} of ${pages}`;
}

function drawUsers(page) {
  const rows = page.content || [];
  $("user-count").textContent = `${page.totalElements} ${page.totalElements === 1 ? "account" : "accounts"}`;
  $("table").innerHTML = tableOf(["User", "Role", "Bharosa", "Joined", "Actions"], rows.map(user => `
    <tr data-user="${escapeHtml(user.id)}">
      <td><button class="text-button" data-detail="${escapeHtml(user.id)}">${escapeHtml(user.email)}</button>
        <div class="muted">${escapeHtml(userName(user))} · ${escapeHtml(readable(user.status))}</div></td>
      <td>${escapeHtml(rolesLabel(user.roles))}</td>
      <td class="score">${user.bharosaScore == null ? "—" : escapeHtml(user.bharosaScore)}</td>
      <td>${date(user.joinedAt)}</td>
      <td><div class="actions">
        <button class="ghost danger" data-delete="${escapeHtml(user.id)}">Delete</button>
        ${user.merchantId ? `<button class="ghost" data-adjust="${escapeHtml(user.id)}">Adjust score</button>` : ""}
      </div></td>
    </tr>`));
  const byId = new Map(rows.map(user => [user.id, user]));
  $("table").querySelectorAll("[data-user]").forEach(row => {
    row.onclick = (event) => {
      const action = event.target.closest("button");
      if (action?.dataset.delete) return openAction("delete", byId.get(row.dataset.user));
      if (action?.dataset.adjust) return openAction("adjust", byId.get(row.dataset.user));
      selectedUser = row.dataset.user;
      render();
    };
  });
  showPage(page);
  return rows.length;
}

function drawDetail(detail) {
  const { user, activity, outcomes, scoreAdjustments } = detail;
  const activityName = user.roles.includes("MERCHANT") ? "Offers submitted" : "Baskets created";
  const scale = Math.max(1, ...activity.flatMap(day => [safeCount(day.requests), safeCount(day.reservations)]));
  const total = activity.reduce((sum, day) => sum + safeCount(day.requests), 0);
  const reserved = activity.reduce((sum, day) => sum + safeCount(day.reservations), 0);
  const outcomeTotal = outcomes.reduce((sum, outcome) => sum + safeCount(outcome.total), 0);
  const maxOutcome = Math.max(1, ...outcomes.map(outcome => safeCount(outcome.total)));
  const dayLabel = day => new Date(day + "T00:00:00Z").toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
  $("detail-body").innerHTML = `
    <h2 tabindex="-1" id="detail-title">${escapeHtml(userName(user))}</h2>
    <p class="muted">${escapeHtml(user.email)} · ${escapeHtml(rolesLabel(user.roles))}</p>
    <dl class="facts">
      <div><dt>Account status</dt><dd>${statusPill(user.status)}</dd></div>
      <div><dt>Joined</dt><dd>${date(user.joinedAt)}</dd></div>
      <div><dt>Phone</dt><dd>${escapeHtml(user.phone || "Not set")}</dd></div>
      ${user.merchantId ? `<div><dt>Shop</dt><dd>${escapeHtml(user.shopName || "Not yet set up")}</dd></div>
        <div><dt>Bharosa</dt><dd>${escapeHtml(user.bharosaScore)}</dd></div>` : ""}
    </dl>
    <section class="data-section">
      <h3>Activity over the last 30 days</h3>
      <p class="muted">${total} ${activityName.toLowerCase()} · ${reserved} reservations · UTC</p>
      ${total || reserved ? `<figure class="figure">
        <div class="legend"><span>${activityName}</span><span>Reservations</span></div>
        <div class="chart" aria-hidden="true">${activity.map(day => `
          <div class="chart-day" title="${escapeHtml(dayLabel(day.date))}: ${safeCount(day.requests)} ${activityName.toLowerCase()}, ${safeCount(day.reservations)} reservations">
            <i style="height:${100 * safeCount(day.requests) / scale}%"></i>
            <i style="height:${100 * safeCount(day.reservations) / scale}%"></i></div>`).join("")}</div>
        <figcaption class="axis"><span>${escapeHtml(dayLabel(activity[0].date))}</span><span>${escapeHtml(dayLabel(activity.at(-1).date))}</span></figcaption>
      </figure>
      <details><summary>Daily figures</summary><table>${tableOf(["Date (UTC)", activityName, "Reservations"], activity.map(day => `
        <tr><td>${escapeHtml(dayLabel(day.date))}</td><td>${safeCount(day.requests)}</td><td>${safeCount(day.reservations)}</td></tr>`))}</table></details>`
      : '<p class="muted">No activity recorded in this period.</p>'}
    </section>
    <section class="data-section"><h3>Reservation outcomes</h3>
      <p class="muted">${outcomeTotal} lifetime reservations</p>
      ${outcomes.map(outcome => `<div class="outcome"><span>${escapeHtml(readable(outcome.label))}</span>
        <meter min="0" max="${maxOutcome}" value="${safeCount(outcome.total)}" aria-label="${escapeHtml(readable(outcome.label))}"></meter>
        <strong>${safeCount(outcome.total)}</strong></div>`).join("")}
    </section>
    ${user.merchantId ? `<section class="data-section"><h3>Recent score adjustments</h3>
      ${scoreAdjustments.length ? `<div class="tablewrap"><table>${tableOf(["Date", "Previous", "New", "Reason"],
        scoreAdjustments.map(change => `<tr><td>${dateTime(change.changedAt)}</td><td>${escapeHtml(change.previousScore)}</td>
          <td>${escapeHtml(change.newScore)}</td><td>${escapeHtml(change.reason)}</td></tr>`))}</table></div>`
        : '<p class="muted">No manual adjustments.</p>'}</section>` : ""}`;
  $("detail-title").focus({ preventScroll: true });
}

async function render({ background = false } = {}) {
  const request = ++loadVersion;
  window.clearTimeout(feedTimer);
  if (!background) clearError();
  const showDetail = view === "users" && selectedUser !== null;
  $("directory-tools").classList.toggle("hidden", view !== "users" || showDetail);
  $("feed-tools").classList.toggle("hidden", view !== "reservations");
  $("status-filter").classList.toggle("hidden", liveFeed());
  $("feed-state").classList.toggle("hidden", !liveFeed());
  $("detail").classList.toggle("hidden", !showDetail);
  $("table-card").classList.toggle("hidden", showDetail);
  if (!background) {
    $("table").innerHTML = "";
    $("empty").classList.add("hidden");
    $("pagination").classList.add("hidden");
    if (showDetail) $("detail-body").textContent = "Loading account…";
  }
  try {
    const params = new URLSearchParams({ page: pageIndex, size: pageSize });
    if (view === "users") params.set("search", $("search").value.trim());
    if (view === "reservations" && !liveFeed()) params.set("status", $("status").value);
    const path = showDetail ? `users/${encodeURIComponent(selectedUser)}`
      : liveFeed() ? "reservation-feed" : `${view}?${params}`;
    const data = await call(`/api/v1/admin/${path}`);
    if (request !== loadVersion) return;
    if (background) clearError();
    if (showDetail) return drawDetail(data);
    let count = 0;
    if (view === "users") {
      count = drawUsers(data);
    } else if (liveFeed()) {
      count = data.length;
      $("feed-state").textContent = "Updated " + new Date().toLocaleTimeString();
      $("table").innerHTML = tableOf(["Time", "Event", "Current status", "Shop", "Shopper", "Reservation"], data.map(event => `
        <tr><td>${dateTime(event.occurredAt)}</td><td>${escapeHtml(readable(event.eventType))}</td>
        <td>${statusPill(event.status)}</td><td>${escapeHtml(event.storeName)}</td>
        <td>${escapeHtml(event.customerEmail || "Deleted account")}</td><td class="mono" title="${escapeHtml(event.reservationId)}">${escapeHtml(event.reservationId.slice(0, 8))}</td></tr>`));
    } else if (view === "reservations") {
      const rows = data.content || [];
      count = rows.length;
      $("table").innerHTML = tableOf(["Reserved", "Status", "Shop", "Reservation"], rows.map(item => `
        <tr><td>${dateTime(item.reservedAt)}</td><td>${statusPill(item.status)}</td><td>${escapeHtml(item.storeName)}</td>
        <td class="mono" title="${escapeHtml(item.id)}">${escapeHtml(item.id.slice(0, 8))}</td></tr>`));
      showPage(data);
    } else {
      const rows = data.content || [];
      count = rows.length;
      $("table").innerHTML = view === "merchants"
        ? tableOf(["Merchant", "Bharosa", "Joined", "Actions"], rows.map(merchant => `
          <tr><td>${escapeHtml(merchant.email || "Deleted account")}</td><td class="score">${escapeHtml(merchant.bharosaScore)}</td><td>${date(merchant.createdAt)}</td>
          <td>${merchant.email ? `<button class="ghost" data-score-id="${escapeHtml(merchant.merchantId)}">Adjust score</button>` : ""}</td></tr>`))
        : tableOf(["Store", "Type", "City", "Merchant"], rows.map(store => `
          <tr><td>${escapeHtml(store.name)}</td><td>${escapeHtml(readable(store.businessType))}</td>
          <td>${escapeHtml(store.city)}</td><td>${escapeHtml(store.merchantEmail || "Deleted account")}</td></tr>`));
      $("table").querySelectorAll("[data-score-id]").forEach(button => {
        button.onclick = () => openAction("adjust", rows.find(row => row.merchantId === button.dataset.scoreId));
      });
      showPage(data);
    }
    $("empty").textContent = liveFeed() ? "No reservation events yet." : "No results found.";
    $("empty").classList.toggle("hidden", count !== 0);
  } catch (error) {
    if (request !== loadVersion) return;
    if (view === "reservations") $("feed-state").textContent = "Refresh failed";
    if (error.status === 401 || error.status === 403) {
      signedIn = false;
      resetAdminSignIn();
      $("console").classList.add("hidden");
      $("signout").classList.add("hidden");
      $("auth").classList.remove("hidden");
    }
    showError(error.message);
  } finally {
    if (liveFeed() && request === loadVersion && !document.hidden && signedIn) {
      feedTimer = window.setTimeout(() => render({ background: true }), 10000);
    }
  }
}

document.addEventListener("visibilitychange", () => {
  window.clearTimeout(feedTimer);
  if (!document.hidden && signedIn && liveFeed()) render({ background: true });
});

let pendingAction = null;
function openAction(kind, user) {
  if (!user) return;
  pendingAction = { kind, user };
  $("action-title").textContent = kind === "delete" ? "Delete account" : "Adjust Bharosa score";
  $("action-copy").textContent = kind === "delete"
    ? `Delete ${user.email}? Sign-in and profile details will be removed. Past transaction records are retained.`
    : `Score adjustment for ${user.email}.`;
  $("score-fields").classList.toggle("hidden", kind !== "adjust");
  $("delta").required = kind === "adjust";
  $("reason").required = kind === "adjust";
  $("delta").value = "";
  $("reason").value = "";
  $("action-error").textContent = "";
  $("confirm-action").textContent = kind === "delete" ? "Delete account" : "Save adjustment";
  $("confirm-action").classList.toggle("danger", kind === "delete");
  $("action-dialog").showModal();
}

$("cancel-action").onclick = () => $("action-dialog").close();
$("action-dialog").addEventListener("cancel", event => {
  if ($("confirm-action").disabled) event.preventDefault();
});
$("action-form").onsubmit = async event => {
  event.preventDefault();
  const { kind, user } = pendingAction;
  $("action-error").textContent = "";
  const delta = Number($("delta").value);
  const reason = $("reason").value.trim();
  if (kind === "adjust" && (!Number.isInteger(delta) || delta === 0 || !reason)) {
    $("action-error").textContent = "Enter a non-zero whole number and a reason.";
    return;
  }
  $("confirm-action").disabled = $("cancel-action").disabled = true;
  try {
    if (kind === "delete") {
      await call(`/api/v1/admin/users/${encodeURIComponent(user.id)}`, { method: "DELETE" });
    } else {
      await call(`/api/v1/admin/merchants/${encodeURIComponent(user.merchantId)}/bharosa-score`, {
        method: "POST", body: { delta, reason }
      });
    }
    $("action-dialog").close();
    if (kind === "delete") selectedUser = null;
    render();
  } catch (error) {
    $("action-error").textContent = error.message;
  } finally {
    $("confirm-action").disabled = $("cancel-action").disabled = false;
  }
};

// Resume an existing session.
void enterConsole(true);
