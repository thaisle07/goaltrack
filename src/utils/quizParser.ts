import JSZip from 'jszip';
import {
  Quiz,
  QuizAttempt,
  QuizAttemptAnswer,
  QuizMatchingPair,
  QuizOption,
  QuizQuestion,
  QuizQuestionType,
} from '../types/academic';
import { uid } from './uehGrading';
import type { AppLanguage } from './i18n';

export interface ParsedQuestionDraft {
  Section: string;
  Question_Type: QuizQuestionType;
  Prompt: string;
  Image_Data_Url?: string;
  Options: QuizOption[];
  Correct_Option_Ids: string[];
  Accepted_Answers?: string[];
  Case_Sensitive?: boolean;
  Matching_Pairs?: QuizMatchingPair[];
  Matching_Distractors?: string[];
  Drag_Drop_Choices?: QuizOption[];
  Points: number;
  Explanation: string;
}

export function getQuestionTypeLabel(qType: QuizQuestionType, lang: AppLanguage = 'vi'): string {
  switch (qType) {
    case 'single':
      return lang === 'en' ? 'Multiple choice (Single)' : '1 đáp án đúng';
    case 'multiple':
      return lang === 'en' ? 'Multiple choice (Multi)' : 'Nhiều đáp án đúng';
    case 'true_false':
      return lang === 'en' ? 'True/False' : 'Đúng/Sai';
    case 'matching':
      return 'Matching';
    case 'short_answer':
      return 'Short answer';
    case 'drag_drop_text':
      return 'Drag and drop into text';
    default:
      return lang === 'en' ? 'Multiple choice (Single)' : '1 đáp án đúng';
  }
}

export function extractDragDropBlankNumbers(prompt: string): number[] {
  const matches = Array.from((prompt || '').matchAll(/\[\[(\d+)\]\]/g));
  const seen = new Set<number>();
  const ordered: number[] = [];
  for (const m of matches) {
    const num = Number(m[1]);
    if (!Number.isNaN(num) && num > 0 && !seen.has(num)) {
      seen.add(num);
      ordered.push(num);
    }
  }
  return ordered;
}

export function hasQuestionValidAnswerKey(q: {
  Question_Type: QuizQuestionType;
  Prompt?: string;
  Options?: QuizOption[];
  Correct_Option_Ids?: string[];
  Accepted_Answers?: string[];
  Matching_Pairs?: QuizMatchingPair[];
  Drag_Drop_Choices?: QuizOption[];
}): boolean {
  switch (q.Question_Type) {
    case 'true_false':
      return (q.Correct_Option_Ids || []).some((id) => id === 'true' || id === 'false');
    case 'short_answer':
      return (q.Accepted_Answers || []).some((a) => a.trim().length > 0);
    case 'matching': {
      const validPairs = (q.Matching_Pairs || []).filter((p) => p.prompt.trim() && p.match.trim());
      return validPairs.length >= 2;
    }
    case 'drag_drop_text': {
      const blanks = extractDragDropBlankNumbers(q.Prompt || '');
      if (blanks.length === 0) return false;
      const choices = q.Drag_Drop_Choices || [];
      return blanks.every((_, idx) => {
        const expectedId = q.Correct_Option_Ids?.[idx] || String(blanks[idx]);
        const choice = choices.find((c) => c.id === expectedId);
        return Boolean(choice && choice.text.trim().length > 0);
      });
    }
    case 'single':
    case 'multiple':
    default:
      return (q.Correct_Option_Ids || []).length > 0;
  }
}

export interface QuizParseResult {
  questions: ParsedQuestionDraft[];
  warnings: string[];
  missingKeyCount: number;
  detectedFormat: string;
}

const OPTION_LETTERS = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const CORRECT_TOKEN = '[[GT_CORRECT]]';

function normalizeOptionId(raw: string): string {
  return raw.trim().toLowerCase();
}

function cleanTextLine(s: string): string {
  return s.replace(/\u00a0/g, ' ').replace(/\r/g, '').trim();
}

/**
 * Đọc file Word (.docx) bằng JSZip, giữ nguyên cấu trúc đoạn và nhận diện in đậm / gạch chân / highlight
 * để tự động đoán đáp án đúng nếu file Word đánh dấu trực tiếp lên phương án.
 */
async function extractDocxText(buffer: ArrayBuffer, lang: AppLanguage = 'vi'): Promise<string> {
  const zip = await JSZip.loadAsync(buffer);
  const docFile = zip.file('word/document.xml');
  if (!docFile) {
    throw new Error(
      lang === 'en'
        ? 'Invalid Word (.docx) file or missing document.xml content.'
        : 'File Word (.docx) không hợp lệ hoặc thiếu nội dung document.xml.'
    );
  }
  const xmlText = await docFile.async('string');
  const parser = new DOMParser();
  const xmlDoc = parser.parseFromString(xmlText, 'application/xml');
  const paragraphs = Array.from(xmlDoc.getElementsByTagNameNS('*', 'p'));

  const lines: string[] = [];
  for (const p of paragraphs) {
    const runs = Array.from(p.getElementsByTagNameNS('*', 'r'));
    if (runs.length === 0) continue;

    let rawText = '';
    let emphasizedChars = 0;
    let totalChars = 0;

    for (const r of runs) {
      const tNodes = Array.from(r.getElementsByTagNameNS('*', 't'));
      let runStr = '';
      for (const t of tNodes) {
        runStr += t.textContent || '';
      }
      if (!runStr) continue;

      const rPr = r.getElementsByTagNameNS('*', 'rPr')[0];
      let isMarked = false;
      if (rPr) {
        const b = rPr.getElementsByTagNameNS('*', 'b')[0];
        const bVal = b?.getAttribute('w:val') ?? b?.getAttribute('val');
        const hasBold = Boolean(b && bVal !== '0' && bVal !== 'false');

        const u = rPr.getElementsByTagNameNS('*', 'u')[0];
        const uVal = u?.getAttribute('w:val') ?? u?.getAttribute('val');
        const hasUnderline = Boolean(u && uVal !== 'none');

        const hl = rPr.getElementsByTagNameNS('*', 'highlight')[0];
        const hlVal = hl?.getAttribute('w:val') ?? hl?.getAttribute('val');
        const hasHighlight = Boolean(hl && hlVal && hlVal !== 'none');

        const color = rPr.getElementsByTagNameNS('*', 'color')[0];
        const cVal = (color?.getAttribute('w:val') ?? color?.getAttribute('val') ?? '').toUpperCase();
        const hasAccentColor = Boolean(
          cVal && cVal !== 'AUTO' && cVal !== '000000' && cVal !== '111827' && cVal !== '333333'
        );

        isMarked = hasHighlight || hasUnderline || hasAccentColor || hasBold;
      }

      const trimmedLen = runStr.trim().length;
      totalChars += trimmedLen;
      if (isMarked) emphasizedChars += trimmedLen;
      rawText += runStr;
    }

    const cleaned = cleanTextLine(rawText);
    if (!cleaned) continue;

    const looksLikeOption = /^(?:\*|\[\s*x\s*\]\s*)?\(?([A-Ha-h])[.)\]]\s+/.test(cleaned);
    if (looksLikeOption && totalChars > 0 && emphasizedChars / totalChars >= 0.6) {
      lines.push(`${CORRECT_TOKEN} ${cleaned}`);
    } else {
      lines.push(cleaned);
    }
  }

  return lines.join('\n');
}

function decodePdfLiteralString(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === '\\' && i + 1 < raw.length) {
      const next = raw[i + 1];
      if (next === 'n') {
        out += '\n';
        i++;
      } else if (next === 'r') {
        out += '\r';
        i++;
      } else if (next === 't') {
        out += '\t';
        i++;
      } else if (next === '(' || next === ')' || next === '\\') {
        out += next;
        i++;
      } else if (/[0-7]/.test(next)) {
        let oct = next;
        if (i + 2 < raw.length && /[0-7]/.test(raw[i + 2])) oct += raw[i + 2];
        if (i + 3 < raw.length && /[0-7]/.test(raw[i + 3])) oct += raw[i + 3];
        out += String.fromCharCode(parseInt(oct, 8));
        i += oct.length;
      } else {
        out += next;
        i++;
      }
    } else {
      out += ch;
    }
  }

  if (out.length >= 2 && out.charCodeAt(0) === 0xfe && out.charCodeAt(1) === 0xff) {
    let utf16 = '';
    for (let i = 2; i + 1 < out.length; i += 2) {
      utf16 += String.fromCharCode((out.charCodeAt(i) << 8) | out.charCodeAt(i + 1));
    }
    return utf16;
  }
  return out;
}

function extractTextTokensFromPdfContent(content: string): string[] {
  const chunks: string[] = [];
  const btBlocks = content.match(/BT[\s\S]*?ET/g) || [content];
  for (const block of btBlocks) {
    const parts: string[] = [];
    const literalRegex = /\(([^\\()]*(?:\\.[^\\()]*)*)\)\s*(?:Tj|'|")/g;
    let m: RegExpExecArray | null;
    while ((m = literalRegex.exec(block)) !== null) {
      parts.push(decodePdfLiteralString(m[1]));
    }
    const arrayRegex = /\[((?:[^[\]]|\([^)]*\))*)\]\s*TJ/g;
    while ((m = arrayRegex.exec(block)) !== null) {
      const inner = m[1];
      const itemRegex = /\(([^\\()]*(?:\\.[^\\()]*)*)\)/g;
      let im: RegExpExecArray | null;
      let joined = '';
      while ((im = itemRegex.exec(inner)) !== null) {
        joined += decodePdfLiteralString(im[1]);
      }
      if (joined.trim()) parts.push(joined);
    }
    if (parts.length > 0) {
      chunks.push(parts.join(' ').replace(/\s+/g, ' ').trim());
    }
  }
  return chunks.filter(Boolean);
}

async function inflateBytes(bytes: Uint8Array): Promise<Uint8Array | null> {
  if (typeof DecompressionStream === 'undefined') return null;
  for (const format of ['deflate', 'deflate-raw'] as const) {
    try {
      const ds = new DecompressionStream(format);
      const writer = ds.writable.getWriter();
      writer.write(new Uint8Array(bytes));
      writer.close();
      const resp = new Response(ds.readable);
      const buf = await resp.arrayBuffer();
      return new Uint8Array(buf);
    } catch {
      // Try next compression container format
    }
  }
  return null;
}

async function extractPdfText(buffer: ArrayBuffer, lang: AppLanguage = 'vi'): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const latin = new TextDecoder('latin1').decode(bytes);
  const collected: string[] = [];

  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = streamRegex.exec(latin)) !== null) {
    const startOffset = match.index + match[0].indexOf(match[1]);
    const endOffset = startOffset + match[1].length;
    const rawSlice = bytes.subarray(startOffset, endOffset);

    const headerContext = latin.slice(Math.max(0, match.index - 220), match.index);
    const isFlate = /FlateDecode/.test(headerContext);

    let decodedText = '';
    if (isFlate) {
      const inflated = await inflateBytes(rawSlice);
      if (inflated) {
        decodedText = new TextDecoder('latin1').decode(inflated);
      }
    } else {
      decodedText = match[1];
    }

    if (decodedText && /BT[\s\S]*ET|Tj|TJ/.test(decodedText)) {
      collected.push(...extractTextTokensFromPdfContent(decodedText));
    }
  }

  const joined = collected.join('\n').trim();
  if (!joined) {
    throw new Error(
      lang === 'en'
        ? 'Cannot read text directly from this PDF (it may be scanned or use custom font encoding). Copy text from the PDF and paste it into the text box, or save as .docx / .txt.'
        : 'Không thể đọc văn bản trực tiếp từ PDF này (có thể là PDF dạng ảnh scan hoặc mã hóa font đặc biệt). Bạn hãy copy văn bản từ PDF dán vào ô văn bản hoặc lưu sang .docx / .txt.'
    );
  }
  return joined;
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const ch = csvText[i];
    if (inQuotes) {
      if (ch === '"' && csvText[i + 1] === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field.trim());
        field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && csvText[i + 1] === '\n') i++;
        row.push(field.trim());
        if (row.some((c) => c.length > 0)) rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field.trim());
    if (row.some((c) => c.length > 0)) rows.push(row);
  }
  return rows;
}

function parseCsvToDrafts(csvText: string, lang: AppLanguage = 'vi'): QuizParseResult {
  const rows = parseCsvRows(csvText);
  if (rows.length === 0) {
    return {
      questions: [],
      warnings: [lang === 'en' ? 'CSV file is empty.' : 'File CSV trống.'],
      missingKeyCount: 0,
      detectedFormat: 'CSV',
    };
  }

  const headerLower = rows[0].map((c) => c.toLowerCase());
  const hasHeader = headerLower.some((h) => /question|câu|prompt|a|option/.test(h));
  const dataRows = hasHeader ? rows.slice(1) : rows;

  const findCol = (patterns: RegExp[], fallback: number): number => {
    if (!hasHeader) return fallback;
    const idx = headerLower.findIndex((h) => patterns.some((p) => p.test(h)));
    return idx >= 0 ? idx : fallback;
  };

  const qIdx = findCol([/question|câu|nội dung|prompt/], 0);
  const aIdx = findCol([/^a$|^option.?a|đáp án a|pa.?a/], 1);
  const bIdx = findCol([/^b$|^option.?b|đáp án b|pa.?b/], 2);
  const cIdx = findCol([/^c$|^option.?c|đáp án c|pa.?c/], 3);
  const dIdx = findCol([/^d$|^option.?d|đáp án d|pa.?d/], 4);
  const ansIdx = findCol([/answer|đáp án đúng|correct|key/], 5);
  const expIdx = findCol([/explain|giải thích/], 6);
  const secIdx = findCol([/section|chương|phần/], 7);

  const questions: ParsedQuestionDraft[] = [];
  for (const r of dataRows) {
    const prompt = (r[qIdx] || '').trim();
    if (!prompt) continue;
    const optsRaw = [r[aIdx], r[bIdx], r[cIdx], r[dIdx]].map((v) => (v || '').trim());
    const options: QuizOption[] = [];
    optsRaw.forEach((text, i) => {
      if (text) options.push({ id: OPTION_LETTERS[i], text });
    });
    if (options.length < 2) continue;

    const rawAns = (r[ansIdx] || '').trim();
    const correctIds = rawAns
      .split(/[,;\s/|]+/)
      .map((t) => normalizeOptionId(t))
      .filter((id) => options.some((o) => o.id === id));

    questions.push({
      Section: (r[secIdx] || '').trim() || 'Chung',
      Question_Type: correctIds.length > 1 ? 'multiple' : 'single',
      Prompt: prompt,
      Options: options,
      Correct_Option_Ids: correctIds,
      Points: 1,
      Explanation: (r[expIdx] || '').trim(),
    });
  }

  const missingKeyCount = questions.filter((q) => q.Correct_Option_Ids.length === 0).length;
  return {
    questions,
    warnings:
      missingKeyCount > 0
        ? [
            lang === 'en'
              ? `${missingKeyCount} question(s) are missing a correct answer key.`
              : `Có ${missingKeyCount} câu chưa xác định đáp án đúng.`,
          ]
        : [],
    missingKeyCount,
    detectedFormat: 'CSV',
  };
}

function parseJsonToDrafts(jsonText: string, lang: AppLanguage = 'vi'): QuizParseResult {
  const parsed = JSON.parse(jsonText);
  const arr = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed?.questions)
    ? parsed.questions
    : [];
  const questions: ParsedQuestionDraft[] = [];

  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const prompt = String(item.Prompt || item.prompt || item.question || '').trim();
    if (!prompt) continue;

    const rawType = String(item.Question_Type || item.questionType || item.type || '').toLowerCase();
    const section = String(item.Section || item.section || 'Chung').trim() || 'Chung';
    const points = Number(item.Points || item.points) || 1;
    const explanation = String(item.Explanation || item.explanation || '').trim();

    if (rawType === 'true_false' || rawType === 'truefalse') {
      const rawCorrect = Array.isArray(item.Correct_Option_Ids)
        ? item.Correct_Option_Ids[0]
        : item.correct ?? item.answer;
      const normalized = String(rawCorrect || '').trim().toLowerCase();
      const key = normalized === 'false' || normalized === 'sai' || normalized === 'b' ? 'false' : 'true';
      questions.push({
        Section: section,
        Question_Type: 'true_false',
        Prompt: prompt,
        Options: [
          { id: 'true', text: 'Đúng' },
          { id: 'false', text: 'Sai' },
        ],
        Correct_Option_Ids: [key],
        Points: points,
        Explanation: explanation,
      });
      continue;
    }

    if (rawType === 'short_answer' || rawType === 'shortanswer') {
      const rawAcc = item.Accepted_Answers || item.acceptedAnswers || item.answer || [];
      const accepted = Array.isArray(rawAcc)
        ? rawAcc.map((x: unknown) => String(x || '').trim()).filter(Boolean)
        : typeof rawAcc === 'string'
        ? rawAcc.split('|').map((s) => s.trim()).filter(Boolean)
        : [];
      if (accepted.length === 0) continue;
      questions.push({
        Section: section,
        Question_Type: 'short_answer',
        Prompt: prompt,
        Options: [],
        Correct_Option_Ids: [],
        Accepted_Answers: accepted,
        Case_Sensitive: Boolean(item.Case_Sensitive ?? item.caseSensitive),
        Points: points,
        Explanation: explanation,
      });
      continue;
    }

    if (rawType === 'matching' && Array.isArray(item.Matching_Pairs || item.matchingPairs)) {
      const rawPairs = item.Matching_Pairs || item.matchingPairs;
      const pairs: QuizMatchingPair[] = rawPairs
        .map((p: unknown, idx: number) => {
          if (!p || typeof p !== 'object') return null;
          const obj = p as { id?: string; prompt?: string; match?: string };
          if (!obj.prompt || !obj.match) return null;
          return {
            id: String(obj.id || `m${idx + 1}`),
            prompt: String(obj.prompt).trim(),
            match: String(obj.match).trim(),
          };
        })
        .filter((x: QuizMatchingPair | null): x is QuizMatchingPair => Boolean(x));
      if (pairs.length < 2) continue;
      const distractors = Array.isArray(item.Matching_Distractors || item.matchingDistractors)
        ? (item.Matching_Distractors || item.matchingDistractors)
            .map((d: unknown) => String(d || '').trim())
            .filter(Boolean)
        : [];
      questions.push({
        Section: section,
        Question_Type: 'matching',
        Prompt: prompt,
        Options: [],
        Correct_Option_Ids: [],
        Matching_Pairs: pairs,
        Matching_Distractors: distractors,
        Points: points,
        Explanation: explanation,
      });
      continue;
    }

    if ((rawType === 'drag_drop_text' || rawType === 'ddwtos') && Array.isArray(item.Drag_Drop_Choices || item.dragDropChoices)) {
      const rawChoices = item.Drag_Drop_Choices || item.dragDropChoices;
      const choices: QuizOption[] = rawChoices
        .map((c: unknown, idx: number) => {
          if (typeof c === 'string') return { id: String(idx + 1), text: c.trim() };
          if (c && typeof c === 'object') {
            const obj = c as { id?: string; text?: string };
            return { id: String(obj.id || idx + 1), text: String(obj.text || '').trim() };
          }
          return null;
        })
        .filter((x: QuizOption | null): x is QuizOption => Boolean(x && x.text));
      const rawCorrect = Array.isArray(item.Correct_Option_Ids)
        ? item.Correct_Option_Ids.map((c: unknown) => String(c))
        : extractDragDropBlankNumbers(prompt).map((n) => String(n));
      if (choices.length === 0) continue;
      questions.push({
        Section: section,
        Question_Type: 'drag_drop_text',
        Prompt: prompt,
        Options: [],
        Correct_Option_Ids: rawCorrect,
        Drag_Drop_Choices: choices,
        Points: points,
        Explanation: explanation,
      });
      continue;
    }

    let options: QuizOption[] = [];
    if (Array.isArray(item.Options || item.options)) {
      const rawOpts = item.Options || item.options;
      options = rawOpts
        .map((o: unknown, i: number) => {
          if (typeof o === 'string') return { id: OPTION_LETTERS[i] || `o${i}`, text: o.trim() };
          if (o && typeof o === 'object') {
            const obj = o as { id?: string; text?: string; label?: string };
            return {
              id: normalizeOptionId(obj.id || OPTION_LETTERS[i] || `o${i}`),
              text: String(obj.text || obj.label || '').trim(),
            };
          }
          return null;
        })
        .filter((x: QuizOption | null): x is QuizOption => Boolean(x && x.text));
    }
    if (options.length < 2) continue;

    const rawCorrect = item.Correct_Option_Ids || item.correct || item.answer || [];
    const correctIds: string[] = Array.isArray(rawCorrect)
      ? rawCorrect.map((c: unknown) => normalizeOptionId(String(c)))
      : typeof rawCorrect === 'string'
      ? rawCorrect
          .split(/[,;\s/|]+/)
          .map((c) => normalizeOptionId(c))
          .filter(Boolean)
      : [];

    questions.push({
      Section: section,
      Question_Type: correctIds.length > 1 || rawType === 'multiple' ? 'multiple' : 'single',
      Prompt: prompt,
      Options: options,
      Correct_Option_Ids: correctIds.filter((id) => options.some((o) => o.id === id)),
      Points: points,
      Explanation: explanation,
    });
  }

  const missingKeyCount = questions.filter((q) => !hasQuestionValidAnswerKey(q)).length;
  return {
    questions,
    warnings:
      missingKeyCount > 0
        ? [
            lang === 'en'
              ? `${missingKeyCount} question(s) are missing a correct answer key.`
              : `Có ${missingKeyCount} câu chưa xác định đáp án đúng.`,
          ]
        : [],
    missingKeyCount,
    detectedFormat: 'JSON',
  };
}

function htmlStringToPlainText(rawHtml: string): string {
  if (!rawHtml) return '';
  const withLineBreaks = rawHtml
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/\s*(?:p|div|li|tr|h[1-6])\s*>/gi, '\n');
  if (typeof DOMParser !== 'undefined') {
    try {
      const doc = new DOMParser().parseFromString(`<div>${withLineBreaks}</div>`, 'text/html');
      const txt = doc.body.textContent || '';
      return txt
        .replace(/\u00a0/g, ' ')
        .replace(/\r/g, '')
        .split('\n')
        .map((l) => l.trim())
        .filter((l, i, arr) => l !== '' || (i > 0 && arr[i - 1] !== ''))
        .join('\n')
        .trim();
    } catch {
      // fallback below
    }
  }
  return withLineBreaks
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .trim();
}

export function parseMoodleXmlToDrafts(xmlText: string, lang: AppLanguage = 'vi'): QuizParseResult {
  const trimmed = (xmlText || '').trim();
  if (!trimmed) {
    return {
      questions: [],
      warnings: [lang === 'en' ? 'XML file is empty.' : 'File XML trống.'],
      missingKeyCount: 0,
      detectedFormat: 'Moodle XML',
    };
  }
  const parser = new DOMParser();
  const doc = parser.parseFromString(trimmed, 'application/xml');
  const parserError = doc.getElementsByTagName('parsererror')[0];
  if (parserError) {
    throw new Error(
      lang === 'en'
        ? 'Invalid Moodle XML file or XML tag syntax error.'
        : 'File Moodle XML không hợp lệ hoặc bị lỗi cú pháp thẻ XML.'
    );
  }

  const qNodes = Array.from(doc.getElementsByTagName('question'));
  const questions: ParsedQuestionDraft[] = [];
  let currentCategory = 'Chung';
  let skippedUnsupported = 0;

  for (const qNode of qNodes) {
    const qType = (qNode.getAttribute('type') || '').toLowerCase();
    if (qType === 'category') {
      const catTextEl = qNode.querySelector('category > text') || qNode.getElementsByTagName('text')[0];
      const rawCat = htmlStringToPlainText(catTextEl?.textContent || '');
      if (rawCat) {
        const cleanedCat = rawCat
          .replace(/^\$course\$\/top\//i, '')
          .replace(/^\$course\$\//i, '')
          .replace(/^\$system\$\/top\//i, '')
          .trim();
        if (cleanedCat) {
          const parts = cleanedCat.split('/').filter(Boolean);
          currentCategory = parts[parts.length - 1] || cleanedCat;
        }
      }
      continue;
    }

    const supportedXmlTypes = ['multichoice', 'truefalse', 'matching', 'shortanswer', 'ddwtos'];
    if (qType && !supportedXmlTypes.includes(qType)) {
      skippedUnsupported += 1;
      continue;
    }

    const qTextEl = qNode.querySelector('questiontext > text') || qNode.querySelector('questiontext');
    const prompt = htmlStringToPlainText(qTextEl?.textContent || '');
    if (!prompt) continue;

    // Optional Moodle XML embedded image (<file encoding="base64"> or data:image/... inside questiontext)
    let imageDataUrl = '';
    const qtContainer = qNode.querySelector('questiontext');
    if (qtContainer) {
      const fileEl = Array.from(qtContainer.getElementsByTagName('file')).find((f) => {
        const fname = (f.getAttribute('name') || '').toLowerCase();
        const enc = (f.getAttribute('encoding') || '').toLowerCase();
        return enc === 'base64' && /\.(png|jpe?g|gif|webp)$/i.test(fname);
      });
      if (fileEl && fileEl.textContent?.trim()) {
        const fname = (fileEl.getAttribute('name') || '').toLowerCase();
        const mime = fname.endsWith('.png')
          ? 'image/png'
          : fname.endsWith('.webp')
          ? 'image/webp'
          : fname.endsWith('.gif')
          ? 'image/gif'
          : 'image/jpeg';
        imageDataUrl = `data:${mime};base64,${fileEl.textContent.trim().replace(/\s+/g, '')}`;
      }
    }

    const defaultGrade = Number(qNode.getElementsByTagName('defaultgrade')[0]?.textContent?.trim() || '1');
    const points = !Number.isNaN(defaultGrade) && defaultGrade > 0 ? defaultGrade : 1;
    const feedbackEl = qNode.querySelector('generalfeedback > text') || qNode.querySelector('generalfeedback');
    const explanation = htmlStringToPlainText(feedbackEl?.textContent || '');

    if (qType === 'truefalse') {
      const answerEls = Array.from(qNode.getElementsByTagName('answer'));
      let correctKey: 'true' | 'false' = 'true';
      for (const ansEl of answerEls) {
        const fraction = Number(ansEl.getAttribute('fraction') || '0');
        const txt = htmlStringToPlainText((ansEl.querySelector('text') || ansEl)?.textContent || '').toLowerCase();
        if (!Number.isNaN(fraction) && fraction > 0) {
          correctKey = txt === 'false' || txt === 'sai' ? 'false' : 'true';
        }
      }
      questions.push({
        Section: currentCategory,
        Question_Type: 'true_false',
        Prompt: prompt,
        Image_Data_Url: imageDataUrl || undefined,
        Options: [
          { id: 'true', text: 'Đúng' },
          { id: 'false', text: 'Sai' },
        ],
        Correct_Option_Ids: [correctKey],
        Points: points,
        Explanation: explanation,
      });
      continue;
    }

    if (qType === 'shortanswer') {
      const answerEls = Array.from(qNode.getElementsByTagName('answer'));
      const accepted: string[] = [];
      for (const ansEl of answerEls) {
        const fraction = Number(ansEl.getAttribute('fraction') || '0');
        const ansTxt = htmlStringToPlainText((ansEl.querySelector('text') || ansEl)?.textContent || '');
        if (ansTxt && (!Number.isNaN(fraction) ? fraction > 0 : true)) {
          accepted.push(ansTxt);
        }
      }
      if (accepted.length === 0) continue;
      const useCase = qNode.getElementsByTagName('usecase')[0]?.textContent?.trim() === '1';
      questions.push({
        Section: currentCategory,
        Question_Type: 'short_answer',
        Prompt: prompt,
        Image_Data_Url: imageDataUrl || undefined,
        Options: [],
        Correct_Option_Ids: [],
        Accepted_Answers: accepted,
        Case_Sensitive: useCase,
        Points: points,
        Explanation: explanation,
      });
      continue;
    }

    if (qType === 'matching') {
      const subqEls = Array.from(qNode.getElementsByTagName('subquestion'));
      const pairs: QuizMatchingPair[] = [];
      const distractors: string[] = [];
      subqEls.forEach((sq, idx) => {
        const sqTextEl = sq.querySelector(':scope > text') || sq.getElementsByTagName('text')[0];
        const sqAnsEl = sq.querySelector('answer > text') || sq.querySelector('answer');
        const left = htmlStringToPlainText(sqTextEl?.textContent || '');
        const right = htmlStringToPlainText(sqAnsEl?.textContent || '');
        if (left && right) {
          pairs.push({ id: `m${idx + 1}`, prompt: left, match: right });
        } else if (!left && right) {
          distractors.push(right);
        }
      });
      if (pairs.length < 2) continue;
      questions.push({
        Section: currentCategory,
        Question_Type: 'matching',
        Prompt: prompt,
        Image_Data_Url: imageDataUrl || undefined,
        Options: [],
        Correct_Option_Ids: [],
        Matching_Pairs: pairs,
        Matching_Distractors: distractors,
        Points: points,
        Explanation: explanation,
      });
      continue;
    }

    if (qType === 'ddwtos') {
      const dragboxEls = Array.from(qNode.getElementsByTagName('dragbox'));
      const choices: QuizOption[] = dragboxEls
        .map((db, idx) => {
          const tEl = db.querySelector('text') || db;
          const text = htmlStringToPlainText(tEl?.textContent || '');
          return text ? { id: String(idx + 1), text } : null;
        })
        .filter((x: QuizOption | null): x is QuizOption => Boolean(x));
      const blanks = extractDragDropBlankNumbers(prompt);
      if (choices.length === 0 || blanks.length === 0) continue;
      questions.push({
        Section: currentCategory,
        Question_Type: 'drag_drop_text',
        Prompt: prompt,
        Image_Data_Url: imageDataUrl || undefined,
        Options: [],
        Correct_Option_Ids: blanks.map((n) => String(n)),
        Drag_Drop_Choices: choices,
        Points: points,
        Explanation: explanation,
      });
      continue;
    }

    const answerEls = Array.from(qNode.getElementsByTagName('answer'));
    const options: QuizOption[] = [];
    const correctIds: string[] = [];

    answerEls.forEach((ansEl, idx) => {
      const ansTextEl = ansEl.querySelector('text') || ansEl;
      const ansText = htmlStringToPlainText(ansTextEl?.textContent || '');
      if (!ansText) return;
      const optId = OPTION_LETTERS[options.length] || `o${idx}`;
      options.push({ id: optId, text: ansText });
      const fraction = Number(ansEl.getAttribute('fraction') || '0');
      if (!Number.isNaN(fraction) && fraction > 0) {
        correctIds.push(optId);
      }
    });

    if (options.length < 2) continue;

    const singleTag = qNode.getElementsByTagName('single')[0]?.textContent?.trim().toLowerCase();
    const isMultiple = singleTag === 'false' || correctIds.length > 1;
    questions.push({
      Section: currentCategory,
      Question_Type: isMultiple ? 'multiple' : 'single',
      Prompt: prompt,
      Image_Data_Url: imageDataUrl || undefined,
      Options: options,
      Correct_Option_Ids: correctIds,
      Points: points,
      Explanation: explanation,
    });
  }

  const missingKeyCount = questions.filter((q) => !hasQuestionValidAnswerKey(q)).length;
  const warnings: string[] = [];
  if (questions.length === 0) {
    warnings.push(
      lang === 'en'
        ? 'No valid questions found in the Moodle XML file.'
        : 'Không tìm thấy câu hỏi hợp lệ trong file Moodle XML.'
    );
  }
  if (skippedUnsupported > 0) {
    warnings.push(
      lang === 'en'
        ? `Skipped ${skippedUnsupported} question(s) with unsupported XML types.`
        : `Đã bỏ qua ${skippedUnsupported} câu hỏi thuộc định dạng XML chưa hỗ trợ.`
    );
  }
  if (missingKeyCount > 0) {
    warnings.push(
      lang === 'en'
        ? `${missingKeyCount} question(s) are missing a correct answer key.`
        : `Có ${missingKeyCount} câu chưa xác định đáp án đúng.`
    );
  }

  return {
    questions,
    warnings,
    missingKeyCount,
    detectedFormat: 'Moodle XML (.xml)',
  };
}

/**
 * Tách các phương án inline trên cùng 1 dòng như "A. ... B. ... C. ... D. ..."
 */
function expandInlineOptions(line: string): string[] {
  const hasPrefix = line.startsWith(CORRECT_TOKEN);
  const work = hasPrefix ? line.slice(CORRECT_TOKEN.length).trim() : line;
  // Detect multiple options A. ... B. ... or a) ... b) ...
  const matches = Array.from(work.matchAll(/(?:^|\s)(\*?\(?[A-Ha-h][.)\]])\s+/g));
  if (matches.length <= 1) return [line];

  const out: string[] = [];
  for (let i = 0; i < matches.length; i++) {
    const start = matches[i].index! + (matches[i][0].startsWith(' ') ? 1 : 0);
    const end = i + 1 < matches.length ? matches[i + 1].index! : work.length;
    const part = work.slice(start, end).trim();
    if (part) out.push(hasPrefix && i === 0 ? `${CORRECT_TOKEN} ${part}` : part);
  }
  return out;
}

/**
 * Bộ phân tích đề thi trắc nghiệm thông minh cho văn bản tiếng Việt / tiếng Anh.
 */
export function parseRawQuizText(rawText: string, lang: AppLanguage = 'vi'): QuizParseResult {
  const text = (rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  const textFormatLabel = lang === 'en' ? 'Plain text' : 'Văn bản';
  if (!text) {
    return {
      questions: [],
      warnings: [lang === 'en' ? 'No content to parse.' : 'Chưa có nội dung để phân tích.'],
      missingKeyCount: 0,
      detectedFormat: textFormatLabel,
    };
  }

  // Hỗ trợ nhận diện XML, CSV hoặc JSON nếu người dùng dán trực tiếp
  if (text.startsWith('<quiz') || text.startsWith('<?xml')) {
    try {
      return parseMoodleXmlToDrafts(text, lang);
    } catch {
      // Fallback to plain text parsing
    }
  }
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      return parseJsonToDrafts(text, lang);
    } catch {
      // Fallback to plain text parsing
    }
  }

  const rawLines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const lines: string[] = [];
  for (const l of rawLines) {
    lines.push(...expandInlineOptions(l));
  }

  const questions: ParsedQuestionDraft[] = [];
  const answerKeyByNumber: Record<number, string[]> = {};
  let inEndAnswerKeyBlock = false;
  let currentSection = 'Chung';
  let currentQ: (ParsedQuestionDraft & { numHint?: number }) | null = null;
  let lastTarget: 'prompt' | 'option' | 'explanation' | null = null;

  const commitQuestion = () => {
    if (!currentQ) return;
    if (currentQ.Prompt.trim() && currentQ.Options.length >= 2) {
      currentQ.Question_Type = currentQ.Correct_Option_Ids.length > 1 ? 'multiple' : 'single';
      questions.push({
        Section: currentQ.Section,
        Question_Type: currentQ.Question_Type,
        Prompt: currentQ.Prompt.trim(),
        Options: currentQ.Options,
        Correct_Option_Ids: currentQ.Correct_Option_Ids,
        Points: currentQ.Points,
        Explanation: currentQ.Explanation.trim(),
      });
    }
    currentQ = null;
    lastTarget = null;
  };

  for (const originalLine of lines) {
    const lineHasToken = originalLine.includes(CORRECT_TOKEN);
    const line = originalLine.replace(CORRECT_TOKEN, '').trim();
    if (!line) continue;

    // 1. Check end-of-document Answer Key header
    if (/^(?:BẢNG\s+)?ĐÁP\s+ÁN(?:\s+THAM\s+KHẢO|\s+CHI\s+TIẾT)?\s*:?\s*$/i.test(line) || /^ANSWER\s+KEY\s*:?\s*$/i.test(line)) {
      commitQuestion();
      inEndAnswerKeyBlock = true;
      continue;
    }

    if (inEndAnswerKeyBlock) {
      const pairs = Array.from(line.matchAll(/(?:Câu\s*)?(\d{1,4})\s*[.:)\-\s]\s*([A-Ha-h](?:\s*[,;/]\s*[A-Ha-h])*)/gi));
      if (pairs.length > 0) {
        for (const p of pairs) {
          const qNum = parseInt(p[1], 10);
          const keys = p[2]
            .split(/[,;/\s]+/)
            .map((k) => normalizeOptionId(k))
            .filter(Boolean);
          if (qNum > 0 && keys.length > 0) {
            answerKeyByNumber[qNum] = keys;
          }
        }
        continue;
      }
    }

    // 2. Check Section / Chapter heading
    if (/^(?:===+\s*)?(?:Phần|Chương|Chuyên đề|Part|Section)\s+[IVX0-9A-Za-z]+/i.test(line) && line.length < 100) {
      commitQuestion();
      inEndAnswerKeyBlock = false;
      currentSection = line.replace(/^=+\s*|\s*=+$/g, '').trim();
      continue;
    }

    // 3. Check Answer line under a question: "Đáp án: B", "Answer: A, C", "Key: D"
    const ansMatch = line.match(/^(?:Đáp án(?:\s+đúng)?|Trả lời|Answer|Key|Correct(?:\s+answer)?)\s*[:=\-]\s*(.+)$/i);
    if (ansMatch && currentQ) {
      const rawKeyPart = ansMatch[1].trim();
      const extracted = rawKeyPart
        .split(/[,;\s/|]+/)
        .map((t) => normalizeOptionId(t.replace(/[^a-hA-H]/g, '')))
        .filter((id) => currentQ!.Options.some((o) => o.id === id));
      if (extracted.length > 0) {
        currentQ.Correct_Option_Ids = Array.from(new Set([...currentQ.Correct_Option_Ids, ...extracted]));
      }
      continue;
    }

    // 4. Check Explanation line
    const expMatch = line.match(/^(?:Giải thích|Hướng dẫn|Explanation|Note|Ghi chú)\s*[:\-]\s*(.+)$/i);
    if (expMatch && currentQ) {
      currentQ.Explanation = currentQ.Explanation ? `${currentQ.Explanation}\n${expMatch[1].trim()}` : expMatch[1].trim();
      lastTarget = 'explanation';
      continue;
    }

    // 5. Check Question header: "Câu 1:", "Câu 1.", "Question 1:", "1.", "1)", "[Câu 1]"
    const canStartNumbered = !currentQ || currentQ.Options.length >= 2;
    const qMatch: RegExpMatchArray | null =
      line.match(/^(?:\[)?(?:Câu(?:\s+hỏi)?|Question|Bài)\s*(\d+)\s*[\].:)\-]\s*(.*)$/i) ||
      (canStartNumbered ? line.match(/^(\d{1,4})\s*[.)]\s+(.+)$/) : null);

    if (qMatch) {
      commitQuestion();
      inEndAnswerKeyBlock = false;
      const numHint = parseInt(qMatch[1], 10);
      const body: string = (qMatch[2] || '').trim();
      currentQ = {
        Section: currentSection,
        Question_Type: 'single',
        Prompt: body,
        Options: [],
        Correct_Option_Ids: [],
        Points: 1,
        Explanation: '',
        numHint: Number.isNaN(numHint) ? undefined : numHint,
      };
      lastTarget = 'prompt';
      continue;
    }

    // 6. Check Option line: "a. ...", "A) ...", "*B. ...", "[x] C. ..."
    const optMatch = line.match(/^(\*|\[\s*[xX]\s*\])?\s*\(?([A-Ha-h])\s*[.)\]]\s*(.+)$/);
    if (optMatch && currentQ) {
      const hasStarPrefix = Boolean(optMatch[1]);
      const optLetter = normalizeOptionId(optMatch[2]);
      let optText = optMatch[3].trim();
      let isMarkedCorrect = lineHasToken || hasStarPrefix;

      if (/\(\s*(?:đúng|correct)\s*\)\s*$/i.test(optText) || /\s+\*\s*$/.test(optText)) {
        isMarkedCorrect = true;
        optText = optText.replace(/\(\s*(?:đúng|correct)\s*\)\s*$/i, '').replace(/\s+\*\s*$/, '').trim();
      }

      if (optText) {
        currentQ.Options.push({ id: optLetter, text: optText });
        if (isMarkedCorrect) {
          currentQ.Correct_Option_Ids = Array.from(new Set([...currentQ.Correct_Option_Ids, optLetter]));
        }
        lastTarget = 'option';
      }
      continue;
    }

    // 7. Standalone line: continuation or unnumbered prompt
    if (currentQ) {
      if (lastTarget === 'option' && currentQ.Options.length > 0 && currentQ.Options.length < 2) {
        const lastOpt = currentQ.Options[currentQ.Options.length - 1];
        lastOpt.text = `${lastOpt.text} ${line}`;
      } else if (lastTarget === 'explanation') {
        currentQ.Explanation = `${currentQ.Explanation}\n${line}`;
      } else if (currentQ.Options.length === 0) {
        currentQ.Prompt = currentQ.Prompt ? `${currentQ.Prompt}\n${line}` : line;
      } else {
        // Likely a new unnumbered question following completed options!
        commitQuestion();
        currentQ = {
          Section: currentSection,
          Question_Type: 'single',
          Prompt: line,
          Options: [],
          Correct_Option_Ids: [],
          Points: 1,
          Explanation: '',
        };
        lastTarget = 'prompt';
      }
    } else {
      currentQ = {
        Section: currentSection,
        Question_Type: 'single',
        Prompt: line,
        Options: [],
        Correct_Option_Ids: [],
        Points: 1,
        Explanation: '',
      };
      lastTarget = 'prompt';
    }
  }

  commitQuestion();

  // Apply end-of-document answer keys if questions don't yet have keys
  if (Object.keys(answerKeyByNumber).length > 0) {
    questions.forEach((q, idx) => {
      const keyList = answerKeyByNumber[idx + 1];
      if (keyList && q.Correct_Option_Ids.length === 0) {
        q.Correct_Option_Ids = keyList.filter((id) => q.Options.some((o) => o.id === id));
        q.Question_Type = q.Correct_Option_Ids.length > 1 ? 'multiple' : 'single';
      }
    });
  }

  const missingKeyCount = questions.filter((q) => q.Correct_Option_Ids.length === 0).length;
  const warnings: string[] = [];
  if (questions.length === 0) {
    warnings.push(
      lang === 'en'
        ? 'No valid questions found (need a prompt and answer options or pairs).'
        : 'Không tìm thấy câu hỏi hợp lệ (cần có nội dung câu hỏi và phương án hoặc cặp ghép).'
    );
  } else if (missingKeyCount > 0) {
    warnings.push(
      lang === 'en'
        ? `Detected ${questions.length} question(s), but ${missingKeyCount} are missing an answer key — you can select answers in the next step.`
        : `Đã nhận diện ${questions.length} câu, nhưng có ${missingKeyCount} câu chưa xác định đáp án đúng — bạn có thể chọn đáp án ở bước tiếp theo.`
    );
  }

  return {
    questions,
    warnings,
    missingKeyCount,
    detectedFormat: textFormatLabel,
  };
}

export async function extractAndParseQuizFile(file: File, lang: AppLanguage = 'vi'): Promise<QuizParseResult> {
  const name = file.name.toLowerCase();
  if (name.endsWith('.xml')) {
    const text = await file.text();
    return parseMoodleXmlToDrafts(text, lang);
  }
  if (name.endsWith('.json')) {
    const text = await file.text();
    return parseJsonToDrafts(text, lang);
  }
  if (name.endsWith('.csv')) {
    const text = await file.text();
    return parseCsvToDrafts(text, lang);
  }
  if (name.endsWith('.docx')) {
    const buf = await file.arrayBuffer();
    const text = await extractDocxText(buf, lang);
    const res = parseRawQuizText(text, lang);
    return { ...res, detectedFormat: 'Word (.docx)' };
  }
  if (name.endsWith('.pdf')) {
    const buf = await file.arrayBuffer();
    const text = await extractPdfText(buf, lang);
    const res = parseRawQuizText(text, lang);
    return { ...res, detectedFormat: 'PDF' };
  }
  if (name.endsWith('.doc')) {
    throw new Error(
      lang === 'en'
        ? 'Legacy .doc format is not supported directly in the browser. Please save as .docx or copy and paste the text.'
        : 'Định dạng .doc cũ chưa được trình duyệt hỗ trợ trực tiếp. Vui lòng lưu lại thành .docx hoặc copy nội dung dán vào khung văn bản.'
    );
  }
  const text = await file.text();
  const res = parseRawQuizText(text, lang);
  return { ...res, detectedFormat: name.endsWith('.md') ? 'Markdown' : 'Text (.txt)' };
}

export type QuizAvailabilityCode = 'upcoming' | 'open' | 'closed';

export interface QuizAvailability {
  code: QuizAvailabilityCode;
  label: string;
  openMs: number | null;
  closeMs: number | null;
  remainingToOpenMs: number | null;
  remainingToCloseMs: number | null;
}

export function getQuizAvailability(
  quiz: Quiz,
  nowMs: number = Date.now(),
  lang: AppLanguage = 'vi'
): QuizAvailability {
  const openMs = quiz.Open_At ? new Date(quiz.Open_At).getTime() : null;
  const closeMs = quiz.Close_At ? new Date(quiz.Close_At).getTime() : null;
  const validOpen = openMs !== null && !Number.isNaN(openMs) ? openMs : null;
  const validClose = closeMs !== null && !Number.isNaN(closeMs) ? closeMs : null;

  if (validOpen !== null && nowMs < validOpen) {
    return {
      code: 'upcoming',
      label: lang === 'en' ? 'Not open yet' : 'Chưa mở đề',
      openMs: validOpen,
      closeMs: validClose,
      remainingToOpenMs: validOpen - nowMs,
      remainingToCloseMs: validClose !== null ? validClose - nowMs : null,
    };
  }
  if (validClose !== null && nowMs > validClose) {
    return {
      code: 'closed',
      label: lang === 'en' ? 'Closed' : 'Đã đóng đề',
      openMs: validOpen,
      closeMs: validClose,
      remainingToOpenMs: null,
      remainingToCloseMs: 0,
    };
  }
  return {
    code: 'open',
    label: lang === 'en' ? 'Open now' : 'Đang mở thi',
    openMs: validOpen,
    closeMs: validClose,
    remainingToOpenMs: null,
    remainingToCloseMs: validClose !== null ? validClose - nowMs : null,
  };
}

function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function createQuizAttemptSession(quiz: Quiz, allQuestions: QuizQuestion[]): QuizAttempt {
  const orderedSource = [...allQuestions].sort((a, b) => a.Order_Index - b.Order_Index);
  let pool = quiz.Shuffle_Questions || (quiz.Random_Count > 0 && quiz.Random_Count < orderedSource.length)
    ? shuffleArray(orderedSource)
    : orderedSource;

  if (quiz.Random_Count > 0 && quiz.Random_Count < pool.length) {
    pool = pool.slice(0, quiz.Random_Count);
  }

  const questionOrder = pool.map((q) => q.Question_ID);
  const optionOrder: Record<string, string[]> = {};
  for (const q of pool) {
    if (q.Question_Type === 'true_false') {
      optionOrder[q.Question_ID] = q.Options.length > 0 ? q.Options.map((o) => o.id) : ['true', 'false'];
    } else if (q.Question_Type === 'matching') {
      const uniqueMatches = Array.from(
        new Set([
          ...(q.Matching_Pairs || []).map((p) => p.match.trim()).filter(Boolean),
          ...(q.Matching_Distractors || []).map((d) => d.trim()).filter(Boolean),
        ])
      );
      optionOrder[q.Question_ID] = shuffleArray(uniqueMatches);
    } else if (q.Question_Type === 'drag_drop_text') {
      const choiceIds = (q.Drag_Drop_Choices || []).map((c) => c.id);
      optionOrder[q.Question_ID] = quiz.Shuffle_Options ? shuffleArray(choiceIds) : choiceIds;
    } else if (q.Question_Type === 'short_answer') {
      optionOrder[q.Question_ID] = [];
    } else {
      const optIds = q.Options.map((o) => o.id);
      optionOrder[q.Question_ID] = quiz.Shuffle_Options ? shuffleArray(optIds) : optIds;
    }
  }

  return {
    Attempt_ID: uid('ATT'),
    Quiz_ID: quiz.Quiz_ID,
    Course_ID: quiz.Course_ID,
    Started_At: new Date().toISOString(),
    Submitted_At: '',
    Duration_Sec: 0,
    Status: 'in_progress',
    Question_Order: questionOrder,
    Option_Order: optionOrder,
    Answers: {},
    Earned_Points: 0,
    Total_Points: pool.reduce((sum, q) => sum + (Number(q.Points) || 1), 0),
    Score_10: 0,
    Correct_Count: 0,
    Total_Count: pool.length,
  };
}

export function isQuestionAnswered(ans?: QuizAttemptAnswer): boolean {
  if (!ans) return false;
  if (Array.isArray(ans.selectedOptionIds) && ans.selectedOptionIds.length > 0) return true;
  if (typeof ans.textAnswer === 'string' && ans.textAnswer.trim().length > 0) return true;
  if (ans.matchingAnswers && Object.values(ans.matchingAnswers).some((v) => String(v || '').trim().length > 0)) {
    return true;
  }
  if (ans.dragDropAnswers && Object.values(ans.dragDropAnswers).some((v) => String(v || '').trim().length > 0)) {
    return true;
  }
  return false;
}

function normalizeShortText(raw: string, caseSensitive?: boolean): string {
  const collapsed = (raw || '').trim().replace(/\s+/g, ' ');
  return caseSensitive ? collapsed : collapsed.toLowerCase();
}

export function isQuestionCorrect(question: QuizQuestion, ans?: QuizAttemptAnswer): boolean {
  if (question.Question_Type === 'short_answer') {
    const userVal = normalizeShortText(ans?.textAnswer || '', question.Case_Sensitive);
    if (!userVal) return false;
    const accepted = (question.Accepted_Answers && question.Accepted_Answers.length > 0
      ? question.Accepted_Answers
      : question.Options.map((o) => o.text)
    )
      .map((s) => normalizeShortText(s, question.Case_Sensitive))
      .filter(Boolean);
    return accepted.includes(userVal);
  }

  if (question.Question_Type === 'matching') {
    const pairs = (question.Matching_Pairs || []).filter((p) => p.prompt.trim() && p.match.trim());
    if (pairs.length === 0) return false;
    return pairs.every((p) => {
      const chosen = (ans?.matchingAnswers?.[p.id] || '').trim().toLowerCase();
      return chosen !== '' && chosen === p.match.trim().toLowerCase();
    });
  }

  if (question.Question_Type === 'drag_drop_text') {
    const blanks = extractDragDropBlankNumbers(question.Prompt);
    if (blanks.length === 0) return false;
    const choices = question.Drag_Drop_Choices || [];
    return blanks.every((blankNum, idx) => {
      const chosenId = ans?.dragDropAnswers?.[String(blankNum)] || '';
      if (!chosenId) return false;
      const expectedId = question.Correct_Option_Ids?.[idx] || String(blankNum);
      if (chosenId === expectedId) return true;
      const chosenText = choices.find((c) => c.id === chosenId)?.text.trim().toLowerCase();
      const expectedText = choices.find((c) => c.id === expectedId)?.text.trim().toLowerCase();
      return Boolean(chosenText && expectedText && chosenText === expectedText);
    });
  }

  const selected = new Set((ans?.selectedOptionIds || []).map((s) => s.toLowerCase()));
  const correct = new Set((question.Correct_Option_Ids || []).map((s) => s.toLowerCase()));
  if (correct.size === 0 || selected.size !== correct.size) return false;
  for (const id of correct) {
    if (!selected.has(id)) return false;
  }
  return true;
}

export function evaluateQuizAttempt(
  attempt: QuizAttempt,
  questions: QuizQuestion[]
): QuizAttempt {
  const qMap: Record<string, QuizQuestion> = {};
  questions.forEach((q) => {
    qMap[q.Question_ID] = q;
  });

  let earnedPoints = 0;
  let totalPoints = 0;
  let correctCount = 0;

  for (const qid of attempt.Question_Order) {
    const q = qMap[qid];
    if (!q) continue;
    const pts = Number(q.Points) || 1;
    totalPoints += pts;
    const ans = attempt.Answers[qid];
    if (isQuestionCorrect(q, ans)) {
      earnedPoints += pts;
      correctCount++;
    }
  }

  const score10 =
    totalPoints > 0 ? Math.round(((earnedPoints / totalPoints) * 10 + Number.EPSILON) * 100) / 100 : 0;

  const submittedAt = new Date().toISOString();
  const startMs = new Date(attempt.Started_At).getTime();
  const endMs = new Date(submittedAt).getTime();
  const durationSec = !Number.isNaN(startMs) ? Math.max(1, Math.round((endMs - startMs) / 1000)) : 0;

  return {
    ...attempt,
    Submitted_At: submittedAt,
    Duration_Sec: durationSec,
    Status: 'submitted',
    Earned_Points: Math.round((earnedPoints + Number.EPSILON) * 100) / 100,
    Total_Points: Math.round((totalPoints + Number.EPSILON) * 100) / 100,
    Score_10: score10,
    Correct_Count: correctCount,
    Total_Count: attempt.Question_Order.length,
  };
}

export function computeQuizFinalGrade(quiz: Quiz, attempts: QuizAttempt[]): number | null {
  const submitted = attempts
    .filter((a) => a.Quiz_ID === quiz.Quiz_ID && a.Status === 'submitted')
    .sort((a, b) => a.Started_At.localeCompare(b.Started_At));
  if (submitted.length === 0) return null;

  switch (quiz.Grade_Method) {
    case 'first':
      return submitted[0].Score_10;
    case 'last':
      return submitted[submitted.length - 1].Score_10;
    case 'average': {
      const avg = submitted.reduce((s, a) => s + a.Score_10, 0) / submitted.length;
      return Math.round((avg + Number.EPSILON) * 100) / 100;
    }
    case 'highest':
    default:
      return Math.max(...submitted.map((a) => a.Score_10));
  }
}

export function formatDurationHMS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function formatDateTimeVN(iso?: string, lang: AppLanguage = 'vi'): string {
  if (!iso) return lang === 'en' ? 'Unlimited' : 'Không giới hạn';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

const MOODLE_WEEKDAYS_EN = [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

const MOODLE_MONTHS_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatMoodleDateTime(iso?: string, _lang: AppLanguage = 'en'): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const wd = MOODLE_WEEKDAYS_EN[d.getDay()];
  const day = d.getDate();
  const month = MOODLE_MONTHS_EN[d.getMonth()];
  const year = d.getFullYear();
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${wd}, ${day} ${month} ${year}, ${hours}:${mins} ${ampm}`;
}

export function sortQuizzesChronological(quizzes: Quiz[]): Quiz[] {
  return [...quizzes].sort((a, b) => {
    const aHas = typeof a.Order_Index === 'number' && Number.isFinite(a.Order_Index);
    const bHas = typeof b.Order_Index === 'number' && Number.isFinite(b.Order_Index);
    if (aHas && bHas && a.Order_Index !== b.Order_Index) {
      return (a.Order_Index as number) - (b.Order_Index as number);
    }
    const ca = a.Created_At || '';
    const cb = b.Created_At || '';
    if (ca !== cb) return ca.localeCompare(cb);
    return a.Quiz_ID.localeCompare(b.Quiz_ID);
  });
}

