import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Code,
  Highlighter,
  ImagePlus,
  Indent,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Outdent,
  Palette,
  Quote,
  Redo2,
  RemoveFormatting,
  Sigma,
  Strikethrough,
  Subscript,
  Superscript,
  Underline,
  Undo2,
} from 'lucide-react';
import {
  compressImageFileToDataUrl,
  extractClipboardImageFile,
  MATH_PRESETS,
  renderMathHtml,
  renderRichHtmlWithMath,
} from '../utils/mathAndMedia';
import { useAppLanguage } from '../utils/i18n';

const ALLOWED_TAGS = new Set([
  'P',
  'DIV',
  'BR',
  'B',
  'STRONG',
  'I',
  'EM',
  'U',
  'S',
  'STRIKE',
  'DEL',
  'SUP',
  'SUB',
  'H1',
  'H2',
  'H3',
  'H4',
  'UL',
  'OL',
  'LI',
  'BLOCKQUOTE',
  'PRE',
  'CODE',
  'HR',
  'A',
  'SPAN',
  'FONT',
  'IMG',
]);

const TEXT_COLORS = [
  '#333333',
  '#005F69',
  '#F26522',
  '#DC2626',
  '#198754',
  '#2563EB',
  '#7C3AED',
  '#666666',
];

const HIGHLIGHT_COLORS = [
  { labelVi: 'Không nền', labelEn: 'No highlight', value: 'transparent' },
  { labelVi: 'Vàng', labelEn: 'Yellow', value: '#FEF08A' },
  { labelVi: 'Xanh ngọc', labelEn: 'Mint', value: '#CCFBF1' },
  { labelVi: 'Hồng nhạt', labelEn: 'Light red', value: '#FEE2E2' },
  { labelVi: 'Xanh dương nhạt', labelEn: 'Light blue', value: '#DBEAFE' },
  { labelVi: 'Xanh lá nhạt', labelEn: 'Light green', value: '#DCFCE7' },
];

export function isRichHtmlContent(value?: string): boolean {
  if (!value) return false;
  return /<\/?(p|div|br|b|strong|i|em|u|s|strike|del|sup|sub|h[1-4]|ul|ol|li|blockquote|pre|code|hr|a|span|font|img)\b/i.test(
    value
  );
}

function isSafeImageSrc(src: string): boolean {
  const s = src.trim();
  if (/^https?:\/\//i.test(s)) return true;
  return /^data:image\/(?:png|jpeg|jpg|gif|webp);base64,[A-Za-z0-9+/=\s]+$/i.test(s);
}

function sanitizeStyleString(styleAttr: string): string {
  const safeParts: string[] = [];
  styleAttr.split(';').forEach((decl) => {
    const colonIdx = decl.indexOf(':');
    if (colonIdx <= 0) return;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const val = decl.slice(colonIdx + 1).trim();
    if (!val || /expression|javascript:|url\s*\(/i.test(val)) return;
    if (
      prop === 'color' ||
      prop === 'background-color' ||
      prop === 'text-align' ||
      prop === 'font-size' ||
      prop === 'font-weight' ||
      prop === 'font-style' ||
      prop === 'text-decoration' ||
      prop === 'text-decoration-line' ||
      prop === 'margin-left' ||
      prop === 'padding-left' ||
      prop === 'max-width' ||
      prop === 'width' ||
      prop === 'height'
    ) {
      safeParts.push(`${prop}: ${val}`);
    }
  });
  return safeParts.join('; ');
}

export function sanitizeRichHtml(rawHtml: string): string {
  if (!rawHtml || !rawHtml.trim()) return '';
  if (typeof DOMParser === 'undefined') {
    return rawHtml.replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '');
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(`<div>${rawHtml}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  if (!root) return '';

  const walk = (node: Node): void => {
    const children = Array.from(node.childNodes);
    for (const child of children) {
      if (child.nodeType === Node.ELEMENT_NODE) {
        const el = child as HTMLElement;
        const tag = el.tagName.toUpperCase();
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'IFRAME' || tag === 'OBJECT' || tag === 'EMBED') {
          el.remove();
          continue;
        }

        // Preserve compact math formula placeholders without storing KaTeX DOM markup
        if (tag === 'SPAN' && el.hasAttribute('data-latex')) {
          const latex = (el.getAttribute('data-latex') || '').trim();
          const display = el.getAttribute('data-display') === 'true';
          if (!latex) {
            el.remove();
            continue;
          }
          const cleanAttrs = Array.from(el.attributes);
          for (const a of cleanAttrs) el.removeAttribute(a.name);
          el.setAttribute('class', 'ueh-math-inline');
          el.setAttribute('data-latex', latex);
          if (display) el.setAttribute('data-display', 'true');
          el.textContent = display ? `$$${latex}$$` : `$${latex}$`;
          continue;
        }

        if (!ALLOWED_TAGS.has(tag)) {
          walk(el);
          const frag = doc.createDocumentFragment();
          while (el.firstChild) frag.appendChild(el.firstChild);
          el.replaceWith(frag);
          continue;
        }

        const attrs = Array.from(el.attributes);
        for (const attr of attrs) {
          const name = attr.name.toLowerCase();
          if (name === 'style') {
            const cleanStyle = sanitizeStyleString(attr.value);
            if (cleanStyle) {
              el.setAttribute('style', cleanStyle);
            } else {
              el.removeAttribute('style');
            }
          } else if (tag === 'A' && name === 'href') {
            const href = attr.value.trim();
            if (/^https?:\/\//i.test(href) || /^mailto:/i.test(href)) {
              el.setAttribute('href', href);
              el.setAttribute('target', '_blank');
              el.setAttribute('rel', 'noopener noreferrer');
            } else {
              el.removeAttribute('href');
            }
          } else if (tag === 'IMG' && (name === 'src' || name === 'alt')) {
            if (name === 'src') {
              const src = attr.value.trim();
              if (!isSafeImageSrc(src)) {
                el.remove();
                break;
              }
              el.setAttribute('src', src);
            } else {
              el.setAttribute('alt', attr.value.slice(0, 120));
            }
          } else if (tag === 'FONT' && (name === 'color' || name === 'size')) {
            // Keep safe <font color/size> generated by execCommand
          } else {
            el.removeAttribute(attr.name);
          }
        }
        if (el.isConnected) {
          if (tag === 'IMG' && !el.getAttribute('src')) {
            el.remove();
          } else {
            walk(el);
          }
        }
      } else if (child.nodeType === Node.COMMENT_NODE) {
        child.remove();
      }
    }
  };

  walk(root);
  return root.innerHTML;
}

export function renderRichNoteHtml(rawOrSanitizedHtml: string): string {
  const sanitized = sanitizeRichHtml(rawOrSanitizedHtml);
  return renderRichHtmlWithMath(sanitized);
}

export function stripHtmlToPlainText(html: string): string {
  if (!html) return '';
  if (typeof DOMParser === 'undefined') {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent || '').replace(/\u00a0/g, ' ').trim();
}

export function hasRichContent(html: string): boolean {
  if (stripHtmlToPlainText(html)) return true;
  return /<img\b|data-latex=/i.test(html || '');
}

interface RichTextEditorProps {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  minHeightClass?: string;
  resetToken?: string | number;
}

export function RichTextEditor({
  value,
  onChange,
  placeholder,
  minHeightClass = 'min-h-[180px]',
  resetToken,
}: RichTextEditorProps) {
  const { tr } = useAppLanguage();
  const rteUid = useId().replace(/:/g, '');
  const effectivePlaceholder =
    placeholder ||
    tr(
      'Nhập nội dung ghi chú học tập (hỗ trợ dán ảnh Ctrl+V & công thức $...$)...',
      'Enter study notes (supports Ctrl+V image paste & $...$ formulas)...'
    );
  const editorRef = useRef<HTMLDivElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const lastHtmlRef = useRef<string>('');
  const [blockType, setBlockType] = useState<string>('P');
  const [fontSizeVal, setFontSizeVal] = useState<string>('3');
  const [showTextColorMenu, setShowTextColorMenu] = useState(false);
  const [showHighlightMenu, setShowHighlightMenu] = useState(false);
  const [showLinkInput, setShowLinkInput] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');
  const [showMathInput, setShowMathInput] = useState(false);
  const [mathLatex, setMathLatex] = useState('');
  const [mathDisplayMode, setMathDisplayMode] = useState(false);
  const [editingMathEl, setEditingMathEl] = useState<HTMLElement | null>(null);
  const [mediaError, setMediaError] = useState('');
  const savedRangeRef = useRef<Range | null>(null);

  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const normalized = value
      ? isRichHtmlContent(value)
        ? sanitizeRichHtml(value)
        : value.replace(/\n/g, '<br>')
      : '';
    if (normalized !== lastHtmlRef.current) {
      el.innerHTML = renderRichHtmlWithMath(normalized);
      el.querySelectorAll('span[data-latex]').forEach((sp) => {
        sp.setAttribute('contenteditable', 'false');
      });
      lastHtmlRef.current = normalized;
    }
  }, [value, resetToken]);

  const emitChange = () => {
    const el = editorRef.current;
    if (!el) return;
    const clean = sanitizeRichHtml(el.innerHTML);
    lastHtmlRef.current = clean;
    onChange(clean);
  };

  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const r = sel.getRangeAt(0);
      if (editorRef.current?.contains(r.commonAncestorContainer)) {
        savedRangeRef.current = r.cloneRange();
      }
    }
  };

  const restoreSelection = () => {
    const sel = window.getSelection();
    if (savedRangeRef.current && sel) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  };

  const runCmd = (command: string, val?: string) => {
    const el = editorRef.current;
    if (!el) return;
    el.focus();
    restoreSelection();
    document.execCommand(command, false, val);
    saveSelection();
    emitChange();
  };

  const insertImageFile = async (file: File) => {
    setMediaError('');
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1080, 0.82);
      const el = editorRef.current;
      if (!el) return;
      el.focus();
      restoreSelection();
      document.execCommand(
        'insertHTML',
        false,
        `<img src="${dataUrl}" alt="${(file.name || tr('Hình minh họa', 'Image')).replace(/"/g, '&quot;')}" /><br>`
      );
      saveSelection();
      emitChange();
    } catch (err) {
      setMediaError(err instanceof Error ? err.message : tr('Không thể chèn ảnh.', 'Unable to insert image.'));
    }
  };

  const handleInsertLink = () => {
    const trimmed = linkUrl.trim();
    if (!trimmed) {
      setShowLinkInput(false);
      return;
    }
    const finalUrl = /^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const el = editorRef.current;
    if (el) {
      el.focus();
      restoreSelection();
      const sel = window.getSelection();
      if (sel && sel.isCollapsed) {
        document.execCommand(
          'insertHTML',
          false,
          `<a href="${finalUrl.replace(/"/g, '&quot;')}" target="_blank" rel="noopener noreferrer">${finalUrl.replace(/</g, '&lt;')}</a>`
        );
      } else {
        document.execCommand('createLink', false, finalUrl);
      }
      emitChange();
    }
    setLinkUrl('');
    setShowLinkInput(false);
  };

  const mathPreviewHtml = useMemo(
    () => (mathLatex.trim() ? renderMathHtml(mathLatex, mathDisplayMode) : ''),
    [mathLatex, mathDisplayMode]
  );

  const handleInsertMath = () => {
    const cleanLatex = mathLatex.trim();
    if (!cleanLatex) {
      setShowMathInput(false);
      setEditingMathEl(null);
      return;
    }
    const rendered = renderMathHtml(cleanLatex, mathDisplayMode);
    if (editingMathEl && editorRef.current?.contains(editingMathEl)) {
      editingMathEl.setAttribute('data-latex', cleanLatex);
      if (mathDisplayMode) editingMathEl.setAttribute('data-display', 'true');
      else editingMathEl.removeAttribute('data-display');
      editingMathEl.className = mathDisplayMode
        ? 'ueh-math-inline block my-1.5 text-center overflow-x-auto cursor-pointer'
        : 'ueh-math-inline inline-block align-middle mx-0.5 cursor-pointer';
      editingMathEl.innerHTML = rendered;
      emitChange();
    } else {
      const el = editorRef.current;
      if (el) {
        el.focus();
        restoreSelection();
        const cls = mathDisplayMode
          ? 'ueh-math-inline block my-1.5 text-center overflow-x-auto cursor-pointer'
          : 'ueh-math-inline inline-block align-middle mx-0.5 cursor-pointer';
        const dispAttr = mathDisplayMode ? ' data-display="true"' : '';
        const escapedLatex = cleanLatex.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
        document.execCommand(
          'insertHTML',
          false,
          `<span class="${cls}" data-latex="${escapedLatex}"${dispAttr} contenteditable="false">${rendered}</span>&nbsp;`
        );
        saveSelection();
        emitChange();
      }
    }
    setMathLatex('');
    setEditingMathEl(null);
    setShowMathInput(false);
  };

  const toolBtnCls =
    'p-1.5 rounded-[1.5px] text-[#333333] dark:text-slate-200 border border-transparent hover:border-[#CCCCCC] dark:hover:border-slate-600 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer inline-flex items-center justify-center';
  const dividerCls = 'w-px h-5 bg-[#DCDCDC] dark:bg-slate-700 mx-0.5 shrink-0';

  return (
    <div className="border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 rounded-[1.5px]">
      {/* FULL RICH TEXT + IMAGE + MATH FORMATTING TOOLBAR */}
      <div className="px-2 py-1.5 bg-[#F5F5F5] dark:bg-slate-900 border-b border-[#DCDCDC] dark:border-slate-700 flex flex-wrap items-center gap-0.5 text-xs">
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('undo')}
          className={toolBtnCls}
          title={tr('Hoàn tác (Ctrl+Z)', 'Undo (Ctrl+Z)')}
          aria-label={tr('Hoàn tác', 'Undo')}
        >
          <Undo2 className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('redo')}
          className={toolBtnCls}
          title={tr('Làm lại (Ctrl+Y)', 'Redo (Ctrl+Y)')}
          aria-label={tr('Làm lại', 'Redo')}
        >
          <Redo2 className="w-3.5 h-3.5" />
        </button>

        <span className={dividerCls} />

        {/* Block Style Dropdown */}
        <select
          id={`rte-block-type-${rteUid}`}
          name="rteBlockType"
          value={blockType}
          onChange={(e) => {
            const val = e.target.value;
            setBlockType(val);
            runCmd('formatBlock', val);
          }}
          aria-label={tr('Kiểu đoạn văn bản', 'Paragraph style')}
          className="px-2 py-1 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-[#005F69] transition-colors text-[11px] font-semibold text-[#333333] dark:text-slate-200 focus:outline-none cursor-pointer"
        >
          <option value="P">{tr('Đoạn văn', 'Paragraph')}</option>
          <option value="H2">{tr('Tiêu đề lớn', 'Heading 1')}</option>
          <option value="H3">{tr('Tiêu đề vừa', 'Heading 2')}</option>
          <option value="H4">{tr('Tiêu đề nhỏ', 'Heading 3')}</option>
          <option value="BLOCKQUOTE">{tr('Trích dẫn', 'Quote')}</option>
          <option value="PRE">{tr('Khối mã', 'Code block')}</option>
        </select>

        {/* Font Size Dropdown */}
        <select
          id={`rte-font-size-${rteUid}`}
          name="rteFontSize"
          value={fontSizeVal}
          onChange={(e) => {
            const val = e.target.value;
            setFontSizeVal(val);
            runCmd('fontSize', val);
          }}
          aria-label={tr('Cỡ chữ', 'Font size')}
          className="px-2 py-1 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-[#005F69] transition-colors text-[11px] font-semibold text-[#333333] dark:text-slate-200 focus:outline-none cursor-pointer ml-1"
        >
          <option value="2">{tr('Cỡ nhỏ', 'Small')}</option>
          <option value="3">{tr('Cỡ thường', 'Normal')}</option>
          <option value="4">{tr('Cỡ vừa', 'Medium')}</option>
          <option value="5">{tr('Cỡ lớn', 'Large')}</option>
          <option value="6">{tr('Rất lớn', 'Extra large')}</option>
        </select>

        <span className={dividerCls} />

        {/* Bold / Italic / Underline / Strike / Sup / Sub */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('bold')}
          className={toolBtnCls}
          title={tr('In đậm (Ctrl+B)', 'Bold (Ctrl+B)')}
          aria-label={tr('In đậm', 'Bold')}
        >
          <Bold className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('italic')}
          className={toolBtnCls}
          title={tr('In nghiêng (Ctrl+I)', 'Italic (Ctrl+I)')}
          aria-label={tr('In nghiêng', 'Italic')}
        >
          <Italic className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('underline')}
          className={toolBtnCls}
          title={tr('Gạch chân (Ctrl+U)', 'Underline (Ctrl+U)')}
          aria-label={tr('Gạch chân', 'Underline')}
        >
          <Underline className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('strikeThrough')}
          className={toolBtnCls}
          title={tr('Gạch ngang chữ', 'Strikethrough')}
          aria-label={tr('Gạch ngang chữ', 'Strikethrough')}
        >
          <Strikethrough className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('superscript')}
          className={toolBtnCls}
          title={tr('Chỉ số trên (x²)', 'Superscript (x²)')}
          aria-label={tr('Chỉ số trên', 'Superscript')}
        >
          <Superscript className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('subscript')}
          className={toolBtnCls}
          title={tr('Chỉ số dưới (x₂)', 'Subscript (x₂)')}
          aria-label={tr('Chỉ số dưới', 'Subscript')}
        >
          <Subscript className="w-3.5 h-3.5" />
        </button>

        <span className={dividerCls} />

        {/* Text Color Picker */}
        <div className="relative">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
            }}
            onClick={() => {
              setShowTextColorMenu((v) => !v);
              setShowHighlightMenu(false);
              setShowLinkInput(false);
              setShowMathInput(false);
            }}
            className={toolBtnCls}
            title={tr('Màu chữ', 'Text color')}
            aria-label={tr('Màu chữ', 'Text color')}
          >
            <Palette className="w-3.5 h-3.5" />
          </button>
          {showTextColorMenu && (
            <div className="absolute left-0 top-full mt-1 z-30 p-2 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 shadow-md flex items-center gap-1.5 rounded-[1.5px]">
              {TEXT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    runCmd('foreColor', hex);
                    setShowTextColorMenu(false);
                  }}
                  className="w-5 h-5 border border-[#CCCCCC] hover:border-[#005F69] hover:scale-110 transition-transform cursor-pointer rounded-[1.5px]"
                  style={{ backgroundColor: hex }}
                  title={`${tr('Màu', 'Color')} ${hex}`}
                  aria-label={`${tr('Chọn màu', 'Select color')} ${hex}`}
                />
              ))}
              <input
                id={`rte-custom-color-${rteUid}`}
                name="rteCustomColor"
                type="color"
                onChange={(e) => {
                  runCmd('foreColor', e.target.value);
                  setShowTextColorMenu(false);
                }}
                className="w-5 h-5 p-0 border-0 cursor-pointer"
                title={tr('Chọn màu tùy chỉnh', 'Custom color')}
                aria-label={tr('Chọn màu chữ tùy chỉnh', 'Custom text color')}
              />
            </div>
          )}
        </div>

        {/* Highlight Color Picker */}
        <div className="relative">
          <button
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              saveSelection();
            }}
            onClick={() => {
              setShowHighlightMenu((v) => !v);
              setShowTextColorMenu(false);
              setShowLinkInput(false);
              setShowMathInput(false);
            }}
            className={toolBtnCls}
            title={tr('Tô màu nền chữ (Highlight)', 'Text highlight')}
            aria-label={tr('Tô màu nền chữ', 'Text highlight')}
          >
            <Highlighter className="w-3.5 h-3.5" />
          </button>
          {showHighlightMenu && (
            <div className="absolute left-0 top-full mt-1 z-30 p-2 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 shadow-md flex items-center gap-1.5 rounded-[1.5px]">
              {HIGHLIGHT_COLORS.map((hl) => (
                <button
                  key={hl.value}
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => {
                    runCmd('hiliteColor', hl.value);
                    setShowHighlightMenu(false);
                  }}
                  className="w-5 h-5 border border-[#CCCCCC] hover:border-[#005F69] hover:scale-110 transition-transform cursor-pointer flex items-center justify-center text-[10px] rounded-[1.5px]"
                  style={{ backgroundColor: hl.value === 'transparent' ? '#FFFFFF' : hl.value }}
                  title={tr(hl.labelVi, hl.labelEn)}
                  aria-label={tr(hl.labelVi, hl.labelEn)}
                >
                  {hl.value === 'transparent' ? '×' : ''}
                </button>
              ))}
            </div>
          )}
        </div>

        <span className={dividerCls} />

        {/* Alignment */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('justifyLeft')}
          className={toolBtnCls}
          title={tr('Căn trái', 'Align left')}
          aria-label={tr('Căn trái', 'Align left')}
        >
          <AlignLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('justifyCenter')}
          className={toolBtnCls}
          title={tr('Căn giữa', 'Align center')}
          aria-label={tr('Căn giữa', 'Align center')}
        >
          <AlignCenter className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('justifyRight')}
          className={toolBtnCls}
          title={tr('Căn phải', 'Align right')}
          aria-label={tr('Căn phải', 'Align right')}
        >
          <AlignRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('justifyFull')}
          className={toolBtnCls}
          title={tr('Căn đều hai bên', 'Justify')}
          aria-label={tr('Căn đều hai bên', 'Justify')}
        >
          <AlignJustify className="w-3.5 h-3.5" />
        </button>

        <span className={dividerCls} />

        {/* Lists & Indentation */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('insertUnorderedList')}
          className={toolBtnCls}
          title={tr('Danh sách gạch đầu dòng', 'Bullet list')}
          aria-label={tr('Danh sách gạch đầu dòng', 'Bullet list')}
        >
          <List className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('insertOrderedList')}
          className={toolBtnCls}
          title={tr('Danh sách đánh số', 'Numbered list')}
          aria-label={tr('Danh sách đánh số', 'Numbered list')}
        >
          <ListOrdered className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('outdent')}
          className={toolBtnCls}
          title={tr('Giảm thụt lề', 'Decrease indent')}
          aria-label={tr('Giảm thụt lề', 'Decrease indent')}
        >
          <Outdent className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('indent')}
          className={toolBtnCls}
          title={tr('Tăng thụt lề', 'Increase indent')}
          aria-label={tr('Tăng thụt lề', 'Increase indent')}
        >
          <Indent className="w-3.5 h-3.5" />
        </button>

        <span className={dividerCls} />

        {/* Quote / Code / HR / Link / Image / Math / Clear */}
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('formatBlock', 'BLOCKQUOTE')}
          className={toolBtnCls}
          title={tr('Khối trích dẫn', 'Blockquote')}
          aria-label={tr('Khối trích dẫn', 'Blockquote')}
        >
          <Quote className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('formatBlock', 'PRE')}
          className={toolBtnCls}
          title={tr('Khối mã', 'Code block')}
          aria-label={tr('Khối mã', 'Code block')}
        >
          <Code className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('insertHorizontalRule')}
          className={toolBtnCls}
          title={tr('Chèn đường kẻ ngang', 'Insert horizontal line')}
          aria-label={tr('Đường kẻ ngang', 'Horizontal line')}
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            saveSelection();
          }}
          onClick={() => {
            setShowLinkInput((v) => !v);
            setShowTextColorMenu(false);
            setShowHighlightMenu(false);
            setShowMathInput(false);
          }}
          className={toolBtnCls}
          title={tr('Chèn liên kết URL', 'Insert URL link')}
          aria-label={tr('Chèn liên kết', 'Insert link')}
        >
          <Link2 className="w-3.5 h-3.5" />
        </button>

        <input
          ref={imageInputRef}
          id={`rte-image-file-${rteUid}`}
          name="rteImageFile"
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          aria-label={tr('Tải ảnh chèn vào ghi chú', 'Upload image for rich text editor')}
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (f) void insertImageFile(f);
          }}
        />
        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            saveSelection();
          }}
          onClick={() => imageInputRef.current?.click()}
          className={toolBtnCls}
          title={tr('Chèn ảnh (hoặc dán Ctrl+V trực tiếp)', 'Insert image (or Ctrl+V paste)')}
          aria-label={tr('Chèn ảnh', 'Insert image')}
        >
          <ImagePlus className="w-3.5 h-3.5 text-[#005F69] dark:text-teal-400" />
        </button>

        <button
          type="button"
          onMouseDown={(e) => {
            e.preventDefault();
            saveSelection();
          }}
          onClick={() => {
            setEditingMathEl(null);
            setShowMathInput((v) => !v);
            setShowLinkInput(false);
            setShowTextColorMenu(false);
            setShowHighlightMenu(false);
          }}
          className={`${toolBtnCls} gap-0.5 font-semibold text-[#005F69] dark:text-teal-400`}
          title={tr('Chèn công thức toán học (LaTeX)', 'Insert math formula (LaTeX)')}
          aria-label={tr('Chèn công thức toán', 'Insert math formula')}
        >
          <Sigma className="w-3.5 h-3.5" />
          <span className="text-[11px]">{tr('Công thức', 'Formula')}</span>
        </button>

        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => runCmd('removeFormat')}
          className={toolBtnCls}
          title={tr('Xóa định dạng', 'Clear formatting')}
          aria-label={tr('Xóa định dạng', 'Clear formatting')}
        >
          <RemoveFormatting className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Inline URL Link Bar */}
      {showLinkInput && (
        <div className="px-3 py-2 bg-[#FAFAFA] dark:bg-slate-800/80 border-b border-[#DCDCDC] dark:border-slate-700 flex flex-wrap items-center gap-2 text-xs">
          <input
            id={`rte-link-url-${rteUid}`}
            name="rteLinkUrl"
            type="text"
            autoComplete="url"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                handleInsertLink();
              }
            }}
            placeholder={tr('Nhập đường dẫn URL (VD: https://drive.google.com/...)', 'Enter URL (e.g., https://drive.google.com/...)')}
            aria-label={tr('Đường dẫn URL cần chèn', 'URL to insert')}
            className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:border-[#005F69] focus:outline-none"
          />
          <button
            type="button"
            onClick={handleInsertLink}
            className="px-3 py-1.5 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white font-semibold transition-colors cursor-pointer"
          >
            {tr('Chèn liên kết', 'Insert link')}
          </button>
          <button
            type="button"
            onClick={() => setShowLinkInput(false)}
            className="px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 font-semibold transition-colors cursor-pointer"
          >
            {tr('Hủy', 'Cancel')}
          </button>
        </div>
      )}

      {/* Inline Math Formula Composer */}
      {showMathInput && (
        <div className="px-3 py-2.5 bg-[#F8FAFA] dark:bg-slate-900 border-b border-[#DCDCDC] dark:border-slate-700 space-y-2 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-[#005F69] dark:text-teal-400">
              {editingMathEl ? tr('Chỉnh sửa công thức toán', 'Edit math formula') : tr('Chèn công thức toán (LaTeX)', 'Insert math formula (LaTeX)')}
            </span>
            <label
              htmlFor={`rte-math-display-${rteUid}`}
              className="inline-flex items-center gap-1.5 cursor-pointer text-[11px] text-[#555555] dark:text-slate-300"
            >
              <input
                id={`rte-math-display-${rteUid}`}
                name="rteMathDisplayMode"
                type="checkbox"
                checked={mathDisplayMode}
                onChange={(e) => setMathDisplayMode(e.target.checked)}
              />
              <span>{tr('Hiển thị khối căn giữa', 'Display centered block')}</span>
            </label>
          </div>

          <div className="flex flex-wrap gap-1">
            {MATH_PRESETS.map((p) => (
              <button
                key={p.label}
                type="button"
                onClick={() => setMathLatex((prev) => (prev ? `${prev} ${p.latex}` : p.latex))}
                className="px-2 py-1 rounded-[1.5px] border border-[#D4D4D4] dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 text-[11px] text-[#333333] dark:text-slate-200 transition-colors cursor-pointer"
                title={p.latex}
              >
                <span className="font-semibold text-[#005F69] dark:text-teal-400 mr-1">{p.preview}</span>
                <span>{p.label}</span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              id={`rte-math-latex-${rteUid}`}
              name="rteMathLatex"
              type="text"
              autoComplete="off"
              value={mathLatex}
              onChange={(e) => setMathLatex(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleInsertMath();
                }
              }}
              placeholder={tr('VD: NPV = \\sum_{t=0}^{n} \\frac{CF_t}{(1+r)^t} hoặc bấm mẫu ở trên...', 'e.g., NPV = \\sum_{t=0}^{n} \\frac{CF_t}{(1+r)^t} or pick a preset...')}
              aria-label={tr('Công thức toán LaTeX', 'LaTeX math formula')}
              className="flex-1 min-w-[220px] px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 font-mono text-xs focus:border-[#005F69] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleInsertMath}
              className="px-3 py-1.5 rounded-[1.5px] bg-[#005F69] hover:bg-[#004c54] text-white font-semibold transition-colors cursor-pointer"
            >
              {editingMathEl ? tr('Cập nhật công thức', 'Update formula') : tr('Chèn công thức', 'Insert formula')}
            </button>
            <button
              type="button"
              onClick={() => {
                setShowMathInput(false);
                setEditingMathEl(null);
              }}
              className="px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 font-semibold transition-colors cursor-pointer"
            >
              {tr('Hủy', 'Cancel')}
            </button>
          </div>

          {mathPreviewHtml && (
            <div className="px-3 py-2 bg-white dark:bg-slate-950 border border-[#E2E2E2] dark:border-slate-800 overflow-x-auto rounded-[1.5px]">
              <div className="text-[10px] text-[#777777] mb-1">{tr('Xem trước:', 'Preview:')}</div>
              <div dangerouslySetInnerHTML={{ __html: mathPreviewHtml }} />
            </div>
          )}
        </div>
      )}

      {mediaError && (
        <div className="px-3 py-1.5 bg-red-50 dark:bg-red-950/40 border-b border-red-200 dark:border-red-800 text-[11px] font-semibold text-[#DC2626] dark:text-red-400">
          {mediaError}
        </div>
      )}

      {/* WYSIWYG Editable Canvas */}
      <div
        ref={editorRef}
        contentEditable
        suppressContentEditableWarning
        onInput={emitChange}
        onPaste={(e) => {
          const imgFile = extractClipboardImageFile(e.clipboardData);
          if (imgFile) {
            e.preventDefault();
            saveSelection();
            void insertImageFile(imgFile);
          }
        }}
        onDrop={(e) => {
          const imgFile = extractClipboardImageFile(e.dataTransfer);
          if (imgFile) {
            e.preventDefault();
            saveSelection();
            void insertImageFile(imgFile);
          }
        }}
        onClick={(e) => {
          const target = e.target as HTMLElement | null;
          const mathNode = target?.closest?.('span[data-latex]') as HTMLElement | null;
          if (mathNode && editorRef.current?.contains(mathNode)) {
            setEditingMathEl(mathNode);
            setMathLatex(mathNode.getAttribute('data-latex') || '');
            setMathDisplayMode(mathNode.getAttribute('data-display') === 'true');
            setShowMathInput(true);
            setShowLinkInput(false);
          }
        }}
        onBlur={() => {
          saveSelection();
          emitChange();
        }}
        onKeyUp={saveSelection}
        onMouseUp={saveSelection}
        data-placeholder={effectivePlaceholder}
        className={`w-full px-3.5 py-3 text-[13px] text-[#333333] dark:text-slate-100 leading-relaxed focus:outline-none overflow-y-auto max-h-[420px] ${minHeightClass} empty:before:content-[attr(data-placeholder)] empty:before:text-slate-400 empty:before:pointer-events-none [&_h2]:text-lg [&_h2]:font-bold [&_h2]:my-1.5 [&_h3]:text-base [&_h3]:font-bold [&_h3]:my-1 [&_h4]:text-sm [&_h4]:font-bold [&_h4]:my-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:my-1 [&_ol]:list-decimal [&_ol]:pl-5 [&_ol]:my-1 [&_blockquote]:border-l-3 [&_blockquote]:border-[#005F69] [&_blockquote]:pl-3 [&_blockquote]:italic [&_blockquote]:text-[#555555] dark:[&_blockquote]:text-slate-300 [&_pre]:bg-[#F5F5F5] dark:[&_pre]:bg-slate-800 [&_pre]:p-2.5 [&_pre]:font-mono [&_pre]:text-xs [&_a]:text-[#D9530F] [&_hr]:my-2.5 [&_hr]:border-[#DCDCDC] [&_img]:max-w-full [&_img]:h-auto [&_img]:my-2 [&_img]:border [&_img]:border-[#DCDCDC] dark:[&_img]:border-slate-700`}
      />
    </div>
  );
}
