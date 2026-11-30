(function (root) {
  const ERP = (root.ERP = root.ERP || {});
  const utils = ERP.utils;

  const TOAST_ICONS = {
    success: "✓",
    warning: "!",
    error: "✕",
    info: "i"
  };

  function showToast(message, variant = "info", durationMs = 3200) {
    const container = document.getElementById("toast-container");
    if (!container) return;

    const toast = document.createElement("div");
    toast.className = `toast toast-${variant}`;
    toast.setAttribute("role", "status");
    const icon = TOAST_ICONS[variant] || TOAST_ICONS.info;

    toast.innerHTML = `
      <span class="toast-icon" aria-hidden="true">${icon}</span>
      <span class="toast-msg">${utils.escapeHtml(message)}</span>
    `;

    container.appendChild(toast);

    setTimeout(() => {
      toast.classList.add("leaving");
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 220);
    }, durationMs);
  }

  function openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.add("open");
    modal.setAttribute("aria-hidden", "false");

    const firstField = modal.querySelector("input, select, button:not(.modal-close)");
    if (firstField) {
      requestAnimationFrame(() => firstField.focus());
    }
  }

  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
  }

  function closeAllModals() {
    document.querySelectorAll(".modal-backdrop.open").forEach((modal) => {
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
    });
  }

  function renderEmptyRow(colspan, message) {
    return `
      <tr class="empty-state-row">
        <td colspan="${Number(colspan) || 1}">${utils.escapeHtml(message)}</td>
      </tr>
    `;
  }

  function getStatusBadgeClass(status) {
    if (status === "Cobrado" || status === "Pagado") return "badge-income";
    if (status === "Vencida") return "badge-danger";
    if (status === "Pendiente") return "badge-warning";
    return "badge-neutral";
  }

  function getTypeIconMeta(type) {
    if (type === "income") return { symbol: "↓", cssClass: "in" };
    if (type === "capital") return { symbol: "◈", cssClass: "cap" };
    return { symbol: "↑", cssClass: "out" };
  }

  ERP.ui = {
    showToast,
    openModal,
    closeModal,
    closeAllModals,
    renderEmptyRow,
    getStatusBadgeClass,
    getTypeIconMeta
  };
})(typeof window !== "undefined" ? window : globalThis);