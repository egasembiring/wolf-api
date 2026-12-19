const authPanel = document.getElementById("auth-panel");
const accountPanel = document.getElementById("account-panel");
const notice = document.getElementById("notice");
const authForm = document.getElementById("auth-form");
const authSubmit = document.getElementById("auth-submit");
const passwordInput = document.getElementById("auth-password");
const passwordHint = document.getElementById("password-hint");
const keyList = document.getElementById("key-list");
const newKeyPanel = document.getElementById("new-key");
const newKeyValue = document.getElementById("new-key-value");

let authMode = "login";

const request = async (path, options = {}) => {
  const response = await fetch(path, {
    ...options,
    credentials: "same-origin",
    headers: {
      ...(options.body ? { "content-type": "application/json" } : {}),
      ...options.headers
    }
  });
  let payload = {};
  try {
    payload = await response.json();
  } catch {
    if (response.ok) throw new Error("Server returned an invalid response");
  }
  if (!response.ok) {
    const error = new Error(payload.message || "Request gagal. Coba lagi.");
    error.status = response.status;
    throw error;
  }
  return payload.result;
};

const showNotice = (message, type = "error") => {
  notice.textContent = message;
  notice.className = `notice${type === "success" ? " success" : ""}`;
  notice.hidden = false;
};

const clearNotice = () => {
  notice.textContent = "";
  notice.hidden = true;
};

const formatDate = (value) => {
  if (!value) return "Tidak kedaluwarsa";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Tanggal tidak valid" : date.toLocaleDateString("id-ID");
};

const setAuthMode = (mode) => {
  authMode = mode;
  document.querySelectorAll(".auth-tab").forEach((tab) => {
    const active = tab.dataset.mode === mode;
    tab.classList.toggle("active", active);
    tab.setAttribute("aria-selected", String(active));
  });
  const registering = mode === "register";
  authSubmit.textContent = registering ? "Buat akun" : "Masuk ke console";
  passwordInput.autocomplete = registering ? "new-password" : "current-password";
  passwordInput.minLength = registering ? 12 : 1;
  passwordHint.hidden = !registering;
};

const showSignedOut = () => {
  newKeyValue.textContent = "";
  newKeyPanel.hidden = true;
  accountPanel.hidden = true;
  authPanel.hidden = false;
};

const renderKeys = (keys) => {
  keyList.replaceChildren();
  if (keys.length === 0) {
    const empty = document.createElement("div");
    empty.className = "empty-state";
    empty.textContent = "Belum ada API key. Buat key khusus untuk setiap bot atau deployment.";
    keyList.appendChild(empty);
    return;
  }

  for (const key of keys) {
    const row = document.createElement("article");
    row.className = "key-row";
    const details = document.createElement("div");
    details.className = "key-row-main";
    const dot = document.createElement("span");
    dot.className = "key-dot";
    dot.setAttribute("aria-hidden", "true");
    const copy = document.createElement("div");
    copy.className = "key-details";
    const label = document.createElement("p");
    label.className = "key-label";
    label.textContent = key.label;
    const metadata = document.createElement("p");
    metadata.className = "key-meta";
    metadata.textContent = `${key.prefix}… · dibuat ${formatDate(key.createdAt)} · berlaku sampai ${formatDate(key.expiresAt)}`;
    copy.append(label, metadata);
    details.append(dot, copy);

    const revoke = document.createElement("button");
    revoke.className = "button button-quiet button-small";
    revoke.type = "button";
    revoke.textContent = "Cabut key";
    revoke.setAttribute("aria-label", `Cabut API key ${key.label}`);
    revoke.addEventListener("click", async () => {
      if (!window.confirm(`Cabut API key "${key.label}"? Bot yang menggunakannya akan kehilangan akses.`)) return;
      revoke.disabled = true;
      try {
        await request(`/api/keys/${encodeURIComponent(key.id)}`, { method: "DELETE" });
        showNotice("API key berhasil dicabut.", "success");
        await refreshDashboard();
      } catch (error) {
        showNotice(error.message);
        revoke.disabled = false;
      }
    });

    row.append(details, revoke);
    keyList.appendChild(row);
  }
};

const refreshDashboard = async () => {
  const [account, keysResult, usageResult] = await Promise.all([
    request("/api/auth/me"),
    request("/api/keys"),
    request("/api/usage")
  ]);
  const user = account.user;
  const usage = usageResult.usage;
  document.getElementById("account-email").textContent = user.email;
  document.getElementById("plan-badge").textContent = `${user.plan} plan`;
  document.getElementById("usage-period").textContent = usage.period;
  document.getElementById("usage-used").textContent = usage.used.toLocaleString("id-ID");
  document.getElementById("usage-limit").textContent = usage.limit.toLocaleString("id-ID");
  document.getElementById("usage-progress").style.width = `${Math.min(100, (usage.used / usage.limit) * 100)}%`;
  document.querySelector(".progress-track").setAttribute(
    "aria-valuenow",
    String(Math.min(100, Math.round((usage.used / usage.limit) * 100)))
  );
  document.getElementById("usage-caption").textContent =
    `${usage.remaining.toLocaleString("id-ID")} request tersisa. Penggunaan dihitung saat API key disertakan pada route fitur.`;
  renderKeys(keysResult.keys);
  authPanel.hidden = true;
  accountPanel.hidden = false;
};

document.querySelectorAll(".auth-tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    clearNotice();
    setAuthMode(tab.dataset.mode);
  });
});

authForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  clearNotice();
  authSubmit.disabled = true;
  authSubmit.textContent = "Memproses…";
  const form = new FormData(authForm);
  const payload = {
    email: String(form.get("email") || ""),
    password: String(form.get("password") || "")
  };

  try {
    await request(`/api/auth/${authMode === "register" ? "register" : "login"}`, {
      method: "POST",
      body: JSON.stringify(payload)
    });
    authForm.reset();
    showNotice(authMode === "register" ? "Akun dibuat. Selamat datang!" : "Berhasil masuk.", "success");
    await refreshDashboard();
  } catch (error) {
    showNotice(error.message);
  } finally {
    authSubmit.disabled = false;
    authSubmit.textContent = authMode === "register" ? "Buat akun" : "Masuk ke console";
  }
});

document.getElementById("key-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  clearNotice();
  const labelInput = document.getElementById("key-label");
  const expiry = document.getElementById("key-expiry").value;
  const payload = { label: labelInput.value.trim() };
  if (expiry) payload.expiresInDays = Number(expiry);
  const submit = event.currentTarget.querySelector("button[type=submit]");
  submit.disabled = true;

  try {
    const result = await request("/api/keys", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    newKeyValue.textContent = result.key;
    newKeyPanel.hidden = false;
    labelInput.value = "";
    showNotice("Key berhasil dibuat. Salin sekarang; nilainya tidak akan ditampilkan kembali.", "success");
    await refreshDashboard();
  } catch (error) {
    showNotice(error.message);
  } finally {
    submit.disabled = false;
  }
});

document.getElementById("copy-key").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(newKeyValue.textContent);
    showNotice("API key disalin ke clipboard.", "success");
  } catch {
    showNotice("Clipboard tidak tersedia. Salin key secara manual dari kotak di atas.");
  }
});

document.getElementById("refresh-button").addEventListener("click", async () => {
  clearNotice();
  try {
    await refreshDashboard();
    showNotice("Data akun diperbarui.", "success");
  } catch (error) {
    showNotice(error.message);
  }
});

document.getElementById("logout-button").addEventListener("click", async () => {
  try {
    await request("/api/auth/logout", { method: "POST", body: "{}" });
    showSignedOut();
    showNotice("Anda sudah keluar.", "success");
  } catch (error) {
    showNotice(error.message);
  }
});

document.getElementById("password-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  clearNotice();
  const form = event.currentTarget;
  const submit = form.querySelector("button[type=submit]");
  const payload = Object.fromEntries(new FormData(form));
  submit.disabled = true;

  try {
    await request("/api/auth/change-password", {
      method: "POST",
      body: JSON.stringify(payload)
    });
    form.reset();
    showNotice("Password diperbarui. Sesi lain telah dikeluarkan.", "success");
  } catch (error) {
    showNotice(error.message);
  } finally {
    submit.disabled = false;
  }
});

const initialize = async () => {
  setAuthMode("login");
  try {
    await refreshDashboard();
  } catch (error) {
    if (error.status === 401) {
      showSignedOut();
      return;
    }
    showSignedOut();
    showNotice(error.message);
  }
};

initialize();
