/* =========================================================
   SIN NOMBRE ERP — UTILIDADES DE INTERFAZ (TOASTS, MODALES, TABLAS)
   ========================================================= */
(function (root) {
  const ERP = (root.ERP = root.ERP || {});
  const utils = ERP.utils;

  const TOAST_ICONS = {
    success: "✓",
    warning: "!",
    error: "✕",
    info: "i"
  };

  /**
   * Muestra una notificación flotante temporal en la esquina inferior derecha.
   */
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

  /**
   * Abre un modal por ID y sincroniza atributos ARIA y foco inicial.
   */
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

  /**
   * Cierra un modal por ID y actualiza aria-hidden.
   */
  function closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.classList.remove("open");
    modal.setAttribute("aria-hidden", "true");
  }

  /**
   * Cierra todos los modales abiertos (ej. al presionar Escape).
   */
  function closeAllModals() {
    document.querySelectorAll(".modal-backdrop.open").forEach((modal) => {
      modal.classList.remove("open");
      modal.setAttribute("aria-hidden", "true");
    });
  }

  /**
   * Renderiza una fila centrada cuando una tabla no tiene registros.
   */
  function renderEmptyRow(colspan, message) {
    return `
      <tr class="empty-state-row">
        <td colspan="${Number(colspan) || 1}">${utils.escapeHtml(message)}</td>
      </tr>
    `;
  }

  /**
   * Retorna la clase CSS del badge según el estado de una obligación.
   */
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
