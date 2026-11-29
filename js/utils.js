/* =========================================================
   SIN NOMBRE ERP — UTILIDADES DE FORMATO, FECHAS Y SEGURIDAD
   ========================================================= */
(function (root) {
  const ERP = (root.ERP = root.ERP || {});

  /**
   * Redondea montos monetarios a 2 decimales evitando ruido de punto flotante y -0.
   */
  function roundMoney(val) {
    const num = Number(val);
    if (!Number.isFinite(num)) return 0;
    const sign = num < 0 ? -1 : 1;
    const rounded = (Math.round((Math.abs(num) + Number.EPSILON) * 100) / 100) * sign;
    return rounded === 0 ? 0 : rounded;
  }

  /**
   * Formatea un monto en MXN (ej. "$1,250.00" o "+$1,250.00").
   */
  function formatMoney(num, showSign = false) {
    const rounded = roundMoney(num);
    const absFormatted = Math.abs(rounded).toLocaleString("es-MX", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    if (rounded < 0) return `-$${absFormatted}`;
    if (showSign && rounded > 0) return `+$${absFormatted}`;
    return `$${absFormatted}`;
  }

  /**
   * Escapa caracteres HTML peligrosos, incluyendo comillas simples y dobles.
   */
  function escapeHtml(str) {
    return String(str ?? "")
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
  }

  /**
   * Obtiene hasta 2 iniciales limpias incluso si hay espacios múltiples.
   */
  function getInitials(name) {
    return (
      String(name || "")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() || "EM"
    );
  }

  /**
   * Convierte un objeto Date local a cadena ISO "YYYY-MM-DD" sin desfase UTC.
   */
  function toISODate(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, "0");
    const d = String(dateObj.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  /**
   * Retorna la fecha actual local en formato "YYYY-MM-DD".
   */
  function getTodayISO() {
    return toISODate(new Date());
  }

  /**
   * Parsea una fecha ISO "YYYY-MM-DD" a Date local a medianoche.
   */
  function parseISODate(iso) {
    if (typeof iso !== "string") return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
    if (!match) return null;
    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    const dt = new Date(y, m - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
      return null;
    }
    return dt;
  }

  /**
   * Desplaza una fecha ISO por N días en calendario local.
   */
  function shiftDaysISO(iso, days) {
    const dt = parseISODate(iso) || new Date();
    dt.setDate(dt.getDate() + days);
    return toISODate(dt);
  }

  /**
   * Desplaza una fecha ISO por N meses respetando el último día del mes destino.
   */
  function shiftMonthsISO(iso, months) {
    const dt = parseISODate(iso) || new Date();
    const targetDay = dt.getDate();
    dt.setDate(1);
    dt.setMonth(dt.getMonth() + months);
    const maxDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
    dt.setDate(Math.min(targetDay, maxDay));
    return toISODate(dt);
  }

  /**
   * Retorna los límites ISO [start, end] de un mes calendario dado.
   */
  function getMonthBounds(year, monthIndex) {
    const start = toISODate(new Date(year, monthIndex, 1));
    const end = toISODate(new Date(year, monthIndex + 1, 0));
    return { start, end };
  }

  /**
   * Formatea una fecha ISO "YYYY-MM-DD" a texto legible en español (es-MX).
   */
  function formatDateEs(iso) {
    const dt = parseISODate(iso);
    if (!dt) return String(iso || "");
    return new Intl.DateTimeFormat("es-MX", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    }).format(dt);
  }

  /**
   * Retorna la abreviatura del mes capitalizada ("Ene", "Feb", ..., "Dic").
   */
  function formatMonthShortEs(year, monthIndex) {
    const dt = new Date(year, monthIndex, 1);
    const raw = new Intl.DateTimeFormat("es-MX", { month: "short" })
      .format(dt)
      .replace(".", "");
    return raw.charAt(0).toUpperCase() + raw.slice(1);
  }

  /**
   * Formatea una fecha ISO a formato corto "DD Mes" (ej. "27 Nov").
   */
  function formatDayShortEs(iso) {
    const dt = parseISODate(iso);
    if (!dt) return String(iso || "");
    const day = String(dt.getDate()).padStart(2, "0");
    const mon = formatMonthShortEs(dt.getFullYear(), dt.getMonth());
    return `${day} ${mon}`;
  }

  /**
   * Genera un identificador único con baja probabilidad de colisión en lote.
   */
  function generateId(prefix) {
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  }

  /**
   * Descarga un archivo CSV con BOM UTF-8 compatible con Excel en Windows.
   */
  function downloadCSV(filename, headers, rows) {
    const encodeCell = (val) => {
      const text = String(val ?? "").replaceAll('"', '""');
      return `"${text}"`;
    };
    const lines = [
      headers.map(encodeCell).join(","),
      ...rows.map((row) => row.map(encodeCell).join(","))
    ];
    const csvContent = "\uFEFF" + lines.join("\r\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  const utils = {
    roundMoney,
    formatMoney,
    escapeHtml,
    getInitials,
    toISODate,
    getTodayISO,
    parseISODate,
    shiftDaysISO,
    shiftMonthsISO,
    getMonthBounds,
    formatDateEs,
    formatMonthShortEs,
    formatDayShortEs,
    generateId,
    downloadCSV
  };

  ERP.utils = utils;

  if (typeof module !== "undefined" && module.exports) {
    module.exports = utils;
  }
})(typeof window !== "undefined" ? window : globalThis);
