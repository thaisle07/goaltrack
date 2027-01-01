import katex from 'katex';

export interface MathPresetItem {
  label: string;
  latex: string;
  preview: string;
}

export const MATH_PRESETS: MathPresetItem[] = [
  { label: 'Phân số', latex: '\\frac{a}{b}', preview: 'a/b' },
  { label: 'Căn bậc 2', latex: '\\sqrt{x}', preview: '√x' },
  { label: 'Lũy thừa', latex: 'x^{n}', preview: 'xⁿ' },
  { label: 'Chỉ số dưới', latex: 'x_{i}', preview: 'xᵢ' },
  { label: 'Tổng Sigma', latex: '\\sum_{i=1}^{n} x_i', preview: '∑xᵢ' },
  { label: 'Trung bình mẫu', latex: '\\bar{x} = \\frac{1}{n}\\sum_{i=1}^{n} x_i', preview: 'x̄' },
  { label: 'Phương sai', latex: 's^2 = \\frac{1}{n-1}\\sum_{i=1}^{n}(x_i - \\bar{x})^2', preview: 's²' },
  { label: 'Phân phối chuẩn', latex: 'Z = \\frac{X - \\mu}{\\sigma}', preview: 'Z' },
  { label: 'NPV tài chính', latex: 'NPV = \\sum_{t=0}^{n} \\frac{CF_t}{(1+r)^t}', preview: 'NPV' },
  { label: 'Đạo hàm riêng', latex: '\\frac{\\partial y}{\\partial x}', preview: '∂y/∂x' },
  { label: 'Tích phân', latex: '\\int_{a}^{b} f(x)\\,dx', preview: '∫f(x)dx' },
  { label: 'Giới hạn', latex: '\\lim_{x \\to \\infty} f(x)', preview: 'lim' },
  { label: 'Ma trận 2×2', latex: '\\begin{pmatrix} a & b \\\\ c & d \\end{pmatrix}', preview: '[M]' },
  { label: 'Hệ số Hy Lạp', latex: '\\alpha, \\beta, \\sigma, \\mu, \\Delta', preview: 'α β σ' },
  { label: 'So sánh', latex: '\\le \\; \\ge \\; \\neq \\; \\approx', preview: '≤ ≥ ≠' },
];

const ALLOWED_IMAGE_MIME = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'image/gif',
]);

export function extractClipboardImageFile(dt: DataTransfer | null | undefined): File | null {
  if (!dt) return null;
  if (dt.items && dt.items.length > 0) {
    for (let i = 0; i < dt.items.length; i++) {
      const item = dt.items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) return f;
      }
    }
  }
  if (dt.files && dt.files.length > 0) {
    for (let i = 0; i < dt.files.length; i++) {
      const f = dt.files[i];
      if (f.type.startsWith('image/')) return f;
    }
  }
  return null;
}

export async function compressImageFileToDataUrl(
  file: File | Blob,
  maxWidth = 1080,
  quality = 0.82
): Promise<string> {
  const mime = (file.type || 'image/png').toLowerCase();
  if (!ALLOWED_IMAGE_MIME.has(mime) && !mime.startsWith('image/')) {
    throw new Error('Định dạng ảnh không được hỗ trợ.');
  }

  // Keep small animated GIFs intact if <= 1.2 MB
  if (mime === 'image/gif' && file.size <= 1.2 * 1024 * 1024) {
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(new Error('Không thể đọc tệp ảnh.'));
      reader.readAsDataURL(file);
    });
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Không thể tải ảnh để xử lý.'));
      image.src = objectUrl;
    });

    const naturalW = img.naturalWidth || img.width || 800;
    const naturalH = img.naturalHeight || img.height || 600;
    const scale = naturalW > maxWidth ? maxWidth / naturalW : 1;
    const targetW = Math.max(1, Math.round(naturalW * scale));
    const targetH = Math.max(1, Math.round(naturalH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.');
    }
    ctx.fillStyle = '#FFFFFF';
    if (mime !== 'image/png' && mime !== 'image/webp') {
      ctx.fillRect(0, 0, targetW, targetH);
    }
    ctx.drawImage(img, 0, 0, targetW, targetH);

    // Prefer PNG for small sharp screenshots when output stays compact; otherwise JPEG
    if (mime === 'image/png' && file.size <= 350 * 1024) {
      const pngUrl = canvas.toDataURL('image/png');
      if (pngUrl.length <= 450 * 1024) {
        return pngUrl;
      }
    }
    const webpOrJpeg = canvas.toDataURL('image/jpeg', quality);
    return webpOrJpeg;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function renderMathHtml(latex: string, displayMode = false): string {
  const clean = (latex || '').trim();
  if (!clean) return '';
  try {
    return katex.renderToString(clean, {
      displayMode,
      throwOnError: false,
      strict: false,
      output: 'htmlAndMathml',
    });
  } catch {
    return clean
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Render plain text containing $$...$$ (display) or $...$ (inline) math expressions into safe HTML.
 */
export function renderTextWithMathToHtml(plainText: string): string {
  if (!plainText) return '';

  // Match $$...$$ first, then $...$ (requiring non-space after opening $ or non-empty balanced expression)
  const tokenRegex = /(\$\$[\s\S]+?\$\$|\$(?!\s)(?:\\.|[^$\n])+?\$(?!\d))/g;
  let out = '';
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = tokenRegex.exec(plainText)) !== null) {
    if (match.index > lastIndex) {
      out += escapeHtml(plainText.slice(lastIndex, match.index)).replace(/\n/g, '<br />');
    }
    const full = match[0];
    if (full.startsWith('$$') && full.endsWith('$$')) {
      const expr = full.slice(2, -2).trim();
      out += `<span class="block my-1.5 overflow-x-auto text-center">${renderMathHtml(expr, true)}</span>`;
    } else {
      const expr = full.slice(1, -1).trim();
      // Avoid accidental currency ranges like "$10 và $20" unless it contains LaTeX syntax or equals/operators
      const looksLikeCurrencyPair = /^\d[\d.,]*$/.test(expr);
      if (looksLikeCurrencyPair) {
        out += escapeHtml(full);
      } else {
        out += `<span class="inline-block align-middle mx-0.5">${renderMathHtml(expr, false)}</span>`;
      }
    }
    lastIndex = tokenRegex.lastIndex;
  }

  if (lastIndex < plainText.length) {
    out += escapeHtml(plainText.slice(lastIndex)).replace(/\n/g, '<br />');
  }

  return out;
}

/**
 * Enhance sanitized rich HTML so <span class="ueh-math-inline" data-latex="...">
 * and inline $...$ / $$...$$ text expressions render cleanly via KaTeX.
 */
export function renderRichHtmlWithMath(sanitizedHtml: string): string {
  if (!sanitizedHtml) return '';
  if (typeof DOMParser === 'undefined') return sanitizedHtml;

  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${sanitizedHtml}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return sanitizedHtml;

  const mathSpans = Array.from(root.querySelectorAll('span[data-latex]'));
  for (const span of mathSpans) {
    const latex = span.getAttribute('data-latex') || '';
    const displayMode = span.getAttribute('data-display') === 'true';
    span.innerHTML = renderMathHtml(latex, displayMode);
    span.className = displayMode
      ? 'ueh-math-inline block my-1.5 text-center overflow-x-auto'
      : 'ueh-math-inline inline-block align-middle mx-0.5';
  }

  // Also transform any $...$ / $$...$$ typed directly in text nodes outside code/pre/math spans
  const transformTextNodes = (node: Node): void => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.TEXT_NODE) {
        const val = child.nodeValue || '';
        if (val.includes('$')) {
          const rendered = renderTextWithMathToHtml(val);
          if (rendered !== escapeHtml(val).replace(/\n/g, '<br />')) {
            const temp = doc.createElement('span');
            temp.innerHTML = rendered;
            const frag = doc.createDocumentFragment();
            while (temp.firstChild) frag.appendChild(temp.firstChild);
            child.replaceWith(frag);
          }
        }
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        const tag = el.tagName.toUpperCase();
        if (tag === 'PRE' || tag === 'CODE' || el.hasAttribute('data-latex')) continue;
        transformTextNodes(el);
      }
    }
  };

  transformTextNodes(root);
  return root.innerHTML;
}
