import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeftRight,
  ArrowUp,
  Calendar,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  FolderUp,
  HelpCircle,
  Layers,
  ListChecks,
  Move,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import {
  Course,
  GradeItem,
  Quiz,
  QuizExamMode,
  QuizGradeMethod,
  QuizMatchingPair,
  QuizOption,
  QuizQuestion,
  QuizQuestionType,
} from '../types/academic';
import {
  compressImageFileToDataUrl,
  extractClipboardImageFile,
  MATH_PRESETS,
} from '../utils/mathAndMedia';
import {
  extractAndParseQuizFile,
  extractDragDropBlankNumbers,
  getQuestionTypeLabel,
  hasQuestionValidAnswerKey,
  ParsedQuestionDraft,
  parseRawQuizText,
} from '../utils/quizParser';
import { formatCourseDisplayName, localizeExamFormat, localizeGradeCategory, uid } from '../utils/uehGrading';
import { useAppLanguage } from '../utils/i18n';
import { MathText } from './MathText';

interface QuizEditorModalProps {
  initialQuiz: Quiz | null;
  initialQuestions: QuizQuestion[];
  courses: Course[];
  gradeItems: GradeItem[];
  defaultCourseId?: string;
  defaultSectionName?: string;
  onClose: () => void;
  onSave: (quizPayload: Omit<Quiz, 'Quiz_ID' | 'Created_At'>, questionsPayload: Omit<QuizQuestion, 'Quiz_ID'>[], existingQuizId?: string) => void;
}

type MainEditorSection = 'import' | 'questions' | 'settings';

const OPTION_KEYS = ['a', 'b', 'c', 'd', 'e', 'f'];

function createEmptyQuestionByType(qType: QuizQuestionType, lang: 'vi' | 'en' = 'vi'): ParsedQuestionDraft & { Question_ID?: string } {
  const base = {
    Question_ID: uid('QQ'),
    Section: 'Chung',
    Question_Type: qType,
    Prompt: '',
    Points: 1,
    Explanation: '',
  };
  switch (qType) {
    case 'true_false':
      return {
        ...base,
        Options: [
          { id: 'true', text: 'Đúng' },
          { id: 'false', text: 'Sai' },
        ],
        Correct_Option_Ids: ['true'],
      };
    case 'matching':
      return {
        ...base,
        Prompt:
          lang === 'en'
            ? 'Match each item on the left with its corresponding answer on the right:'
            : 'Hãy ghép các mục bên trái với nội dung tương ứng bên phải:',
        Options: [],
        Correct_Option_Ids: [],
        Matching_Pairs: [
          { id: 'm1', prompt: '', match: '' },
          { id: 'm2', prompt: '', match: '' },
        ],
        Matching_Distractors: [],
      };
    case 'short_answer':
      return {
        ...base,
        Options: [],
        Correct_Option_Ids: [],
        Accepted_Answers: [''],
        Case_Sensitive: false,
      };
    case 'drag_drop_text':
      return {
        ...base,
        Prompt:
          lang === 'en'
            ? 'Fill in the blanks [[1]] and [[2]] in the sentence below.'
            : 'Điền từ thích hợp vào chỗ trống [[1]] và [[2]] trong câu sau.',
        Options: [],
        Correct_Option_Ids: ['1', '2'],
        Drag_Drop_Choices: [
          { id: '1', text: '' },
          { id: '2', text: '' },
        ],
      };
    case 'multiple':
      return {
        ...base,
        Options: [
          { id: 'a', text: '' },
          { id: 'b', text: '' },
          { id: 'c', text: '' },
          { id: 'd', text: '' },
        ],
        Correct_Option_Ids: ['a', 'b'],
      };
    case 'single':
    default:
      return {
        ...base,
        Options: [
          { id: 'a', text: '' },
          { id: 'b', text: '' },
          { id: 'c', text: '' },
          { id: 'd', text: '' },
        ],
        Correct_Option_Ids: ['a'],
      };
  }
}

function convertDraftToQuestionType(
  q: ParsedQuestionDraft & { Question_ID?: string },
  nextType: QuizQuestionType
): Partial<ParsedQuestionDraft & { Question_ID?: string }> {
  if (nextType === 'true_false') {
    return {
      Question_Type: 'true_false',
      Options: [
        { id: 'true', text: 'Đúng' },
        { id: 'false', text: 'Sai' },
      ],
      Correct_Option_Ids:
        q.Correct_Option_Ids[0] === 'false' ? ['false'] : ['true'],
    };
  }
  if (nextType === 'matching') {
    const existingPairs =
      q.Matching_Pairs && q.Matching_Pairs.length >= 2
        ? q.Matching_Pairs
        : [
            { id: 'm1', prompt: '', match: '' },
            { id: 'm2', prompt: '', match: '' },
          ];
    return {
      Question_Type: 'matching',
      Matching_Pairs: existingPairs,
      Matching_Distractors: q.Matching_Distractors || [],
    };
  }
  if (nextType === 'short_answer') {
    const existingAcc =
      q.Accepted_Answers && q.Accepted_Answers.length > 0
        ? q.Accepted_Answers
        : [''];
    return {
      Question_Type: 'short_answer',
      Accepted_Answers: existingAcc,
      Case_Sensitive: Boolean(q.Case_Sensitive),
    };
  }
  if (nextType === 'drag_drop_text') {
    const blanks = extractDragDropBlankNumbers(q.Prompt);
    const nextPrompt =
      blanks.length > 0
        ? q.Prompt
        : `${q.Prompt ? `${q.Prompt.trim()} ` : ''}[[1]] [[2]]`.trim();
    const targetBlanks = extractDragDropBlankNumbers(nextPrompt);
    const existingChoices =
      q.Drag_Drop_Choices && q.Drag_Drop_Choices.length > 0
        ? q.Drag_Drop_Choices
        : targetBlanks.map((n) => ({ id: String(n), text: '' }));
    return {
      Question_Type: 'drag_drop_text',
      Prompt: nextPrompt,
      Drag_Drop_Choices: existingChoices,
      Correct_Option_Ids: targetBlanks.map((n) => String(n)),
    };
  }
  const opts =
    q.Options && q.Options.length >= 2 && !(q.Options.length === 2 && q.Options[0].id === 'true')
      ? q.Options
      : [
          { id: 'a', text: '' },
          { id: 'b', text: '' },
          { id: 'c', text: '' },
          { id: 'd', text: '' },
        ];
  const validCorrect = q.Correct_Option_Ids.filter((id) => opts.some((o) => o.id === id));
  return {
    Question_Type: nextType,
    Options: opts,
    Correct_Option_Ids:
      nextType === 'single'
        ? [validCorrect[0] || opts[0].id]
        : validCorrect.length > 0
        ? validCorrect
        : [opts[0].id],
  };
}

const SAMPLE_IMPORT_TEMPLATE_VI = `Phần 1: Khái niệm cơ bản
Câu 1: Hiến pháp được coi là:
*a. Luật cơ bản, có hiệu lực pháp lý cao nhất
b. Luật chuyên ngành
c. Văn bản dưới luật
d. Văn bản hành chính
Giải thích: Hiến pháp là đạo luật gốc của quốc gia, mọi văn bản khác phải phù hợp với Hiến pháp.

Câu 2: Nguyên tắc tối cao của Hiến pháp có nghĩa là:
a. Hiến pháp chỉ áp dụng trong lĩnh vực chính trị
b. Các văn bản khác phải phù hợp với Hiến pháp
c. Các văn bản khác có thể trái Hiến pháp
d. Hiến pháp chỉ có giá trị tham khảo
Đáp án: b`;

const SAMPLE_IMPORT_TEMPLATE_EN = `Section 1: Core Concepts
Question 1: A constitution is considered:
*a. The fundamental law with the highest legal authority
b. A specialized statutory code
c. A sub-law regulation
d. An administrative circular
Explanation: A constitution is the supreme law of the state; all other legal documents must conform to it.

Question 2: The supremacy of the constitution means:
a. It applies only to political organizations
b. All other legal documents must conform to the constitution
c. Other regulations may contradict the constitution
d. It serves only as a reference guide
Answer: b`;

function toQuestionDraft(q: QuizQuestion): ParsedQuestionDraft & { Question_ID?: string } {
  return {
    Question_ID: q.Question_ID,
    Section: q.Section || 'Chung',
    Question_Type: q.Question_Type || 'single',
    Prompt: q.Prompt,
    Image_Data_Url: q.Image_Data_Url || undefined,
    Options: q.Options.map((o) => ({ ...o })),
    Correct_Option_Ids: [...q.Correct_Option_Ids],
    Accepted_Answers: q.Accepted_Answers ? [...q.Accepted_Answers] : undefined,
    Case_Sensitive: q.Case_Sensitive,
    Matching_Pairs: q.Matching_Pairs ? q.Matching_Pairs.map((p) => ({ ...p })) : undefined,
    Matching_Distractors: q.Matching_Distractors ? [...q.Matching_Distractors] : undefined,
    Drag_Drop_Choices: q.Drag_Drop_Choices ? q.Drag_Drop_Choices.map((c) => ({ ...c })) : undefined,
    Points: Number(q.Points) || 1,
    Explanation: q.Explanation || '',
  };
}

function pad2(n: number) {
  return String(n).padStart(2, '0');
}

function getDefaultDateTimeLocal(): string {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}T${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
}

interface DateTimeParts {
  day: number;
  month: number; // 1..12
  year: number;
  hour: number;
  minute: number;
}

function parseDateTimeParts(value: string): DateTimeParts {
  const d = value ? new Date(value) : new Date();
  const safe = Number.isNaN(d.getTime()) ? new Date() : d;
  return {
    day: safe.getDate(),
    month: safe.getMonth() + 1,
    year: safe.getFullYear(),
    hour: safe.getHours(),
    minute: safe.getMinutes(),
  };
}

function buildDateTimeLocal(parts: DateTimeParts): string {
  const maxDay = new Date(parts.year, parts.month, 0).getDate();
  const clampedDay = Math.min(Math.max(1, parts.day), maxDay);
  return `${parts.year}-${pad2(parts.month)}-${pad2(clampedDay)}T${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

const MOODLE_MONTH_LABELS_EN = [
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

type TimingUnit = 'minutes' | 'hours' | 'seconds';

function computeTimeLimitMinutes(amount: number, unit: TimingUnit): number {
  const safeAmt = Math.max(0, Number(amount) || 0);
  if (safeAmt <= 0) return 0;
  if (unit === 'hours') return Math.round(safeAmt * 60);
  if (unit === 'seconds') return Math.max(0.05, Math.round((safeAmt / 60) * 1000) / 1000);
  return Math.round(safeAmt);
}

function MoodleCalendarButton({
  disabled,
  parts,
  onSelectDate,
}: {
  disabled: boolean;
  parts: DateTimeParts;
  onSelectDate: (next: { year: number; month: number; day: number }) => void;
}) {
  const { tr } = useAppLanguage();
  const [open, setOpen] = useState(false);
  const [viewYear, setViewYear] = useState(parts.year);
  const [viewMonth, setViewMonth] = useState(parts.month);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const monthLabels = MOODLE_MONTH_LABELS_EN;
  const weekdayHeaders = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  useEffect(() => {
    if (!open) return;
    setViewYear(parts.year);
    setViewMonth(parts.month);
  }, [open, parts.year, parts.month]);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  const firstWeekday = (new Date(viewYear, viewMonth - 1, 1).getDay() + 6) % 7; // Monday = 0
  const daysInMonth = new Date(viewYear, viewMonth, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const shiftMonth = (delta: number) => {
    const d = new Date(viewYear, viewMonth - 1 + delta, 1);
    setViewYear(d.getFullYear());
    setViewMonth(d.getMonth() + 1);
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        title={tr('Chọn nhanh trên lịch', 'Pick date from calendar')}
        className={`p-1.5 rounded-[1.5px] border transition-colors ${
          disabled
            ? 'border-[#E0E0E0] dark:border-slate-800 bg-[#F3F3F3] dark:bg-slate-800/60 text-slate-400 cursor-not-allowed'
            : 'border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#005F69] text-[#555555] dark:text-slate-300 cursor-pointer'
        }`}
      >
        <Calendar className="w-3.5 h-3.5" />
      </button>

      {open && !disabled && (
        <div className="absolute left-0 top-full mt-1 z-40 w-60 bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 shadow-lg p-2.5 text-xs rounded-[1.5px]">
          <div className="flex items-center justify-between gap-1 pb-2 mb-2 border-b border-[#EAEAEA] dark:border-slate-800">
            <button
              type="button"
              onClick={() => shiftMonth(-1)}
              className="p-1 text-slate-600 dark:text-slate-300 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
              aria-label={tr('Tháng trước', 'Previous month')}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <div className="font-bold text-[#333333] dark:text-slate-100">
              {monthLabels[viewMonth - 1]} {viewYear}
            </div>
            <button
              type="button"
              onClick={() => shiftMonth(1)}
              className="p-1 text-slate-600 dark:text-slate-300 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer"
              aria-label={tr('Tháng sau', 'Next month')}
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center text-[10.5px] font-semibold text-slate-400 mb-1">
            {weekdayHeaders.map((w) => (
              <div key={w} className="py-0.5">
                {w}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center">
            {cells.map((dayNum, idx) => {
              if (!dayNum) return <div key={`empty_${idx}`} />;
              const isSelected =
                dayNum === parts.day && viewMonth === parts.month && viewYear === parts.year;
              return (
                <button
                  key={dayNum}
                  type="button"
                  onClick={() => {
                    onSelectDate({ year: viewYear, month: viewMonth, day: dayNum });
                    setOpen(false);
                  }}
                  className={`py-1 text-[11.5px] tabular-nums transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#005F69] text-white font-bold'
                      : 'text-slate-700 dark:text-slate-200 hover:text-[#005F69] dark:hover:text-teal-300 font-medium'
                  }`}
                >
                  {dayNum}
                </button>
              );
            })}
          </div>

          <div className="pt-2 mt-2 border-t border-[#EAEAEA] dark:border-slate-800 flex justify-between items-center">
            <button
              type="button"
              onClick={() => {
                const now = new Date();
                onSelectDate({
                  year: now.getFullYear(),
                  month: now.getMonth() + 1,
                  day: now.getDate(),
                });
                setOpen(false);
              }}
              className="text-[11px] font-semibold text-[#005F69] dark:text-teal-400 hover:text-[#F26522] transition-colors cursor-pointer"
            >
              {tr('Hôm nay', 'Today')}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors cursor-pointer"
            >
              {tr('Đóng', 'Close')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export function QuizEditorModal({
  initialQuiz,
  initialQuestions,
  courses,
  gradeItems,
  defaultCourseId,
  defaultSectionName,
  onClose,
  onSave,
}: QuizEditorModalProps) {
  const { lang, tr } = useAppLanguage();
  const monthLabels = MOODLE_MONTH_LABELS_EN;
  const moodleQuestionTypes: {
    type: QuizQuestionType;
    label: string;
    description: string;
  }[] = useMemo(
    () => [
      {
        type: 'single',
        label: tr('Multiple choice — 1 đáp án', 'Multiple choice — Single answer'),
        description: tr(
          'Cho phép chọn 1 đáp án đúng duy nhất trong danh sách phương án a, b, c, d.',
          'Allows selecting one single correct answer from choices a, b, c, d.'
        ),
      },
      {
        type: 'multiple',
        label: tr('Multiple choice — Nhiều đáp án', 'Multiple choice — Multiple answers'),
        description: tr(
          'Cho phép thí sinh tích chọn nhiều đáp án đúng cùng lúc.',
          'Allows examinees to select multiple correct answers at once.'
        ),
      },
      {
        type: 'true_false',
        label: tr('Đúng/Sai', 'True/False'),
        description: tr(
          'Dạng câu hỏi chỉ có 2 lựa chọn là Đúng hoặc Sai.',
          'A simple choice question with just two options: True or False.'
        ),
      },
      {
        type: 'matching',
        label: 'Matching',
        description: tr(
          'Ghép mỗi mục ở cột bên trái với câu trả lời tương ứng từ danh sách thả xuống.',
          'Match each item on the left with its corresponding answer from a dropdown menu.'
        ),
      },
      {
        type: 'short_answer',
        label: 'Short answer',
        description: tr(
          'Thí sinh tự nhập câu trả lời bằng một từ hoặc cụm từ ngắn, so khớp với đáp án mẫu.',
          'Examinees type a word or short phrase matched against accepted model answers.'
        ),
      },
      {
        type: 'drag_drop_text',
        label: 'Drag and drop into text',
        description: tr(
          'Kéo thả hoặc chọn các từ/cụm từ còn thiếu vào đúng ô trống [[1]], [[2]] trong đoạn văn.',
          'Drag and drop or select missing words/phrases into blanks [[1]], [[2]] in the passage.'
        ),
      },
    ],
    [lang]
  );

  const defaultCourse = useMemo(() => {
    if (initialQuiz?.Course_ID) return initialQuiz.Course_ID;
    if (defaultCourseId) return defaultCourseId;
    const mc = courses.find(
      (c) => c.Exam_Format === 'Trắc nghiệm' || c.Exam_Format === 'Trắc nghiệm & Tự luận'
    );
    return mc?.Course_ID || courses[0]?.Course_ID || '';
  }, [initialQuiz, defaultCourseId, courses]);

  const [openMainSections, setOpenMainSections] = useState<Record<MainEditorSection, boolean>>(() => ({
    import: !initialQuiz,
    questions: Boolean(initialQuiz && initialQuestions.length > 0),
    settings: Boolean(initialQuiz),
  }));
  const toggleMainSection = (key: MainEditorSection) =>
    setOpenMainSections((prev) => ({ ...prev, [key]: !prev[key] }));
  const allMainExpanded =
    openMainSections.import && openMainSections.questions && openMainSections.settings;
  const toggleAllMainSections = () => {
    const nextVal = !allMainExpanded;
    setOpenMainSections({ import: nextVal, questions: nextVal, settings: nextVal });
  };

  // Quiz Settings State
  const [courseId, setCourseId] = useState(defaultCourse);
  const [title, setTitle] = useState(initialQuiz?.Title || '');
  const [sectionName, setSectionName] = useState(initialQuiz?.Section_Name || defaultSectionName || 'Chung');
  const [description, setDescription] = useState(initialQuiz?.Description || '');

  const [openEnabled, setOpenEnabled] = useState(Boolean(initialQuiz?.Open_At));
  const [openAt, setOpenAt] = useState(initialQuiz?.Open_At || getDefaultDateTimeLocal());
  const [closeEnabled, setCloseEnabled] = useState(Boolean(initialQuiz?.Close_At));
  const [closeAt, setCloseAt] = useState(initialQuiz?.Close_At || getDefaultDateTimeLocal());

  const initialLimitMin = initialQuiz?.Time_Limit_Min ?? 15;
  const [timeLimitEnabled, setTimeLimitEnabled] = useState(initialLimitMin > 0);
  const [timeLimitAmount, setTimeLimitAmount] = useState(initialLimitMin > 0 ? initialLimitMin : 15);
  const [timeLimitUnit, setTimeLimitUnit] = useState<TimingUnit>('minutes');

  const [autoSubmitOnExpire, setAutoSubmitOnExpire] = useState(
    initialQuiz?.Auto_Submit_On_Expire ?? true
  );
  const [maxAttempts, setMaxAttempts] = useState(initialQuiz?.Max_Attempts ?? 0);
  const [gradeMethod, setGradeMethod] = useState<QuizGradeMethod>(
    initialQuiz?.Grade_Method || 'highest'
  );
  const [passScoreInput, setPassScoreInput] = useState(
    initialQuiz?.Pass_Score_10 !== undefined ? String(initialQuiz.Pass_Score_10) : ''
  );
  const [questionsPerPage, setQuestionsPerPage] = useState(initialQuiz?.Questions_Per_Page ?? 0);
  const [randomCount, setRandomCount] = useState(initialQuiz?.Random_Count ?? 0);
  const [shuffleQuestions, setShuffleQuestions] = useState(initialQuiz?.Shuffle_Questions ?? true);
  const [shuffleOptions, setShuffleOptions] = useState(initialQuiz?.Shuffle_Options ?? true);
  const [allowReview, setAllowReview] = useState(initialQuiz?.Allow_Review ?? true);
  const [examMode, setExamMode] = useState<QuizExamMode>(initialQuiz?.Exam_Mode || 'practice');
  const [targetGradeItemId, setTargetGradeItemId] = useState(
    initialQuiz?.Target_Grade_Item_ID || ''
  );

  const [openSections, setOpenSections] = useState({
    general: true,
    timing: true,
    grade: true,
    layout: true,
    behaviour: true,
  });
  const toggleSection = (key: keyof typeof openSections) =>
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));

  // Questions State
  const [questions, setQuestions] = useState<(ParsedQuestionDraft & { Question_ID?: string })[]>(() =>
    initialQuestions.length > 0
      ? [...initialQuestions].sort((a, b) => a.Order_Index - b.Order_Index).map(toQuestionDraft)
      : []
  );

  // Import State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawImportText, setRawImportText] = useState('');
  const [importMode, setImportMode] = useState<'replace' | 'append'>(
    initialQuestions.length > 0 ? 'append' : 'replace'
  );
  const [isParsingFile, setIsParsingFile] = useState(false);
  const [parseFeedback, setParseFeedback] = useState<{
    tone: 'ok' | 'warn' | 'err';
    message: string;
    previewCount?: number;
    missingKeys?: number;
  } | null>(null);
  const [pendingDrafts, setPendingDrafts] = useState<ParsedQuestionDraft[] | null>(null);
  const [formError, setFormError] = useState('');
  const [openFormulaIdx, setOpenFormulaIdx] = useState<number | null>(null);
  const [previewQuestionMap, setPreviewQuestionMap] = useState<Record<number, boolean>>({});
  const [questionImgError, setQuestionImgError] = useState<Record<number, string>>({});
  const [questionTypePickerOpen, setQuestionTypePickerOpen] = useState(false);
  const [pickedNewQuestionType, setPickedNewQuestionType] = useState<QuizQuestionType>('single');
  const promptInputRefs = useRef<Record<number, HTMLTextAreaElement | null>>({});
  const questionImageInputRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const courseGradeItems = useMemo(
    () => gradeItems.filter((it) => it.Course_ID === courseId),
    [gradeItems, courseId]
  );

  const missingKeyCount = useMemo(
    () => questions.filter((q) => !hasQuestionValidAnswerKey(q)).length,
    [questions]
  );

  const totalPoints = useMemo(
    () => questions.reduce((sum, q) => sum + (Number(q.Points) || 1), 0),
    [questions]
  );

  const handleFileUpload = async (file: File) => {
    setIsParsingFile(true);
    setParseFeedback(null);
    setPendingDrafts(null);
    try {
      const result = await extractAndParseQuizFile(file, lang);
      if (result.questions.length === 0) {
        setParseFeedback({
          tone: 'err',
          message:
            result.warnings[0] ||
            tr(
              `Không nhận diện được câu hỏi từ file "${file.name}".`,
              `Could not recognize any questions from "${file.name}".`
            ),
        });
      } else {
        setPendingDrafts(result.questions);
        if (!title.trim()) {
          const cleanName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
          setTitle(cleanName);
        }
        setParseFeedback({
          tone: result.missingKeyCount > 0 ? 'warn' : 'ok',
          message: tr(
            `Đã nhận diện ${result.questions.length} câu hỏi từ ${result.detectedFormat} ("${file.name}").`,
            `Detected ${result.questions.length} questions from ${result.detectedFormat} ("${file.name}").`
          ),
          previewCount: result.questions.length,
          missingKeys: result.missingKeyCount,
        });
      }
    } catch (err) {
      setParseFeedback({
        tone: 'err',
        message: err instanceof Error ? err.message : tr('Lỗi đọc file đề thi.', 'Failed to read quiz file.'),
      });
    } finally {
      setIsParsingFile(false);
    }
  };

  const handleParseText = () => {
    setParseFeedback(null);
    setPendingDrafts(null);
    const result = parseRawQuizText(rawImportText, lang);
    if (result.questions.length === 0) {
      setParseFeedback({
        tone: 'err',
        message:
          result.warnings[0] ||
          tr('Không tìm thấy câu hỏi hợp lệ trong văn bản đã dán.', 'No valid questions found in pasted text.'),
      });
      return;
    }
    setPendingDrafts(result.questions);
    setParseFeedback({
      tone: result.missingKeyCount > 0 ? 'warn' : 'ok',
      message: tr(
        `Đã phân tích ${result.questions.length} câu hỏi từ văn bản.`,
        `Parsed ${result.questions.length} questions from text.`
      ),
      previewCount: result.questions.length,
      missingKeys: result.missingKeyCount,
    });
  };

  const applyPendingDrafts = () => {
    if (!pendingDrafts || pendingDrafts.length === 0) return;
    const withIds = pendingDrafts.map((d) => ({ ...d, Question_ID: uid('QQ') }));
    setQuestions((prev) => (importMode === 'replace' ? withIds : [...prev, ...withIds]));
    setPendingDrafts(null);
    setParseFeedback(null);
    setOpenMainSections((prev) => ({ ...prev, questions: true }));
  };

  const handleAddQuestionByType = (qType: QuizQuestionType) => {
    setQuestions((prev) => [...prev, createQuestionDraftWithDefaults(qType)]);
    setQuestionTypePickerOpen(false);
  };

  function createQuestionDraftWithDefaults(qType: QuizQuestionType) {
    return createEmptyQuestionByType(qType, lang);
  }

  const updateQuestion = (
    idx: number,
    patch: Partial<ParsedQuestionDraft & { Question_ID?: string }>
  ) => {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= questions.length) return;
    setQuestions((prev) => {
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const removeQuestion = (idx: number) => {
    setQuestions((prev) => prev.filter((_, i) => i !== idx));
  };

  const applyImageToQuestion = async (qIdx: number, file: File) => {
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1080, 0.82);
      updateQuestion(qIdx, { Image_Data_Url: dataUrl });
      setQuestionImgError((prev) => ({ ...prev, [qIdx]: '' }));
    } catch (err) {
      setQuestionImgError((prev) => ({
        ...prev,
        [qIdx]: err instanceof Error ? err.message : tr('Không thể xử lý ảnh.', 'Could not process image.'),
      }));
    }
  };

  const handlePromptPaste = (qIdx: number, e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const imageFile = extractClipboardImageFile(e.clipboardData);
    if (imageFile) {
      e.preventDefault();
      void applyImageToQuestion(qIdx, imageFile);
    }
  };

  const insertMathPresetIntoPrompt = (qIdx: number, latex: string) => {
    const currentPrompt = questions[qIdx]?.Prompt || '';
    const snippet = `$${latex}$`;
    const textarea = promptInputRefs.current[qIdx];
    if (textarea && typeof textarea.selectionStart === 'number') {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd ?? start;
      const next = `${currentPrompt.slice(0, start)}${snippet}${currentPrompt.slice(end)}`;
      updateQuestion(qIdx, { Prompt: next });
      window.setTimeout(() => {
        textarea.focus();
        const caret = start + snippet.length;
        textarea.setSelectionRange(caret, caret);
      }, 0);
    } else {
      const sep = currentPrompt && !currentPrompt.endsWith(' ') && !currentPrompt.endsWith('\n') ? ' ' : '';
      updateQuestion(qIdx, { Prompt: `${currentPrompt}${sep}${snippet}` });
    }
  };

  const insertBlankTokenIntoPrompt = (qIdx: number) => {
    const q = questions[qIdx];
    if (!q) return;
    const existingBlanks = extractDragDropBlankNumbers(q.Prompt);
    let nextNum = 1;
    while (existingBlanks.includes(nextNum)) nextNum++;
    const snippet = `[[${nextNum}]]`;
    const currentPrompt = q.Prompt || '';
    const textarea = promptInputRefs.current[qIdx];
    let nextPrompt = currentPrompt;
    if (textarea && typeof textarea.selectionStart === 'number') {
      const start = textarea.selectionStart;
      const end = textarea.selectionEnd ?? start;
      nextPrompt = `${currentPrompt.slice(0, start)}${snippet}${currentPrompt.slice(end)}`;
      window.setTimeout(() => {
        textarea.focus();
        const caret = start + snippet.length;
        textarea.setSelectionRange(caret, caret);
      }, 0);
    } else {
      const sep = currentPrompt && !currentPrompt.endsWith(' ') && !currentPrompt.endsWith('\n') ? ' ' : '';
      nextPrompt = `${currentPrompt}${sep}${snippet}`;
    }

    const nextBlankList = extractDragDropBlankNumbers(nextPrompt);
    const existingChoices = [...(q.Drag_Drop_Choices || [])];
    const idStr = String(nextNum);
    if (!existingChoices.some((c) => c.id === idStr)) {
      existingChoices.push({ id: idStr, text: '' });
    }
    updateQuestion(qIdx, {
      Prompt: nextPrompt,
      Drag_Drop_Choices: existingChoices,
      Correct_Option_Ids: nextBlankList.map((n) => String(n)),
    });
  };

  const toggleCorrectOption = (qIdx: number, optId: string) => {
    const q = questions[qIdx];
    if (!q) return;
    if (q.Question_Type === 'single' || q.Question_Type === 'true_false') {
      updateQuestion(qIdx, { Correct_Option_Ids: [optId] });
    } else {
      const exists = q.Correct_Option_Ids.includes(optId);
      const next = exists
        ? q.Correct_Option_Ids.filter((id) => id !== optId)
        : [...q.Correct_Option_Ids, optId];
      updateQuestion(qIdx, { Correct_Option_Ids: next });
    }
  };

  const equalizePointsTo10 = () => {
    if (questions.length === 0) return;
    const perQ = Math.round((10 / questions.length) * 100) / 100;
    setQuestions((prev) => prev.map((q) => ({ ...q, Points: perQ })));
  };

  const resetPointsToOne = () => {
    setQuestions((prev) => prev.map((q) => ({ ...q, Points: 1 })));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    if (!courseId) {
      setFormError(tr('Vui lòng chọn học phần gắn với bài thi.', 'Please select a course for this quiz.'));
      setOpenMainSections((prev) => ({ ...prev, settings: true }));
      return;
    }
    if (!title.trim()) {
      setFormError(tr('Vui lòng nhập tên bài thi.', 'Please enter a quiz title.'));
      setOpenMainSections((prev) => ({ ...prev, settings: true }));
      return;
    }
    const effectiveOpenAt = openEnabled ? openAt : '';
    const effectiveCloseAt = closeEnabled ? closeAt : '';
    const effectiveTimeLimitMin = timeLimitEnabled
      ? computeTimeLimitMinutes(timeLimitAmount, timeLimitUnit)
      : 0;
    const effectivePassScore10 =
      passScoreInput.trim() === ''
        ? 5
        : Math.min(10, Math.max(0, Number(passScoreInput) || 0));

    if (
      effectiveOpenAt &&
      effectiveCloseAt &&
      new Date(effectiveCloseAt).getTime() <= new Date(effectiveOpenAt).getTime()
    ) {
      setFormError(
        tr(
          'Thời gian đóng bài kiểm tra phải sau thời gian bắt đầu được phép truy cập.',
          'Exam closing time must be after the opening time.'
        )
      );
      setOpenMainSections((prev) => ({ ...prev, settings: true }));
      return;
    }
    if (questions.length === 0) {
      setFormError(
        tr(
          'Đề thi chưa có câu hỏi nào. Hãy tải file lên hoặc thêm câu hỏi thủ công.',
          'This quiz has no questions yet. Upload a file or add questions manually.'
        )
      );
      setOpenMainSections((prev) => ({ ...prev, import: true }));
      return;
    }
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.Prompt.trim()) {
        setFormError(
          tr(`Câu hỏi #${i + 1} đang thiếu nội dung câu hỏi.`, `Question #${i + 1} is missing question text.`)
        );
        setOpenMainSections((prev) => ({ ...prev, questions: true }));
        return;
      }
      if (q.Question_Type === 'single' || q.Question_Type === 'multiple') {
        if (q.Options.filter((o) => o.text.trim()).length < 2) {
          setFormError(
            tr(`Câu hỏi #${i + 1} chưa đủ tối thiểu 2 đáp án.`, `Question #${i + 1} requires at least 2 options.`)
          );
          setOpenMainSections((prev) => ({ ...prev, questions: true }));
          return;
        }
      } else if (q.Question_Type === 'short_answer') {
        if (!(q.Accepted_Answers || []).some((a) => a.trim())) {
          setFormError(
            tr(
              `Câu hỏi #${i + 1} (Short answer) chưa có đáp án đúng được chấp nhận.`,
              `Question #${i + 1} (Short answer) has no accepted answer.`
            )
          );
          setOpenMainSections((prev) => ({ ...prev, questions: true }));
          return;
        }
      } else if (q.Question_Type === 'matching') {
        const validPairs = (q.Matching_Pairs || []).filter((p) => p.prompt.trim() && p.match.trim());
        if (validPairs.length < 2) {
          setFormError(
            tr(
              `Câu hỏi #${i + 1} (Matching) cần tối thiểu 2 cặp ghép đầy đủ cả 2 vế.`,
              `Question #${i + 1} (Matching) needs at least 2 complete pairs.`
            )
          );
          setOpenMainSections((prev) => ({ ...prev, questions: true }));
          return;
        }
      } else if (q.Question_Type === 'drag_drop_text') {
        const blanks = extractDragDropBlankNumbers(q.Prompt);
        if (blanks.length === 0) {
          setFormError(
            tr(
              `Câu hỏi #${i + 1} (Drag and drop into text) cần có ít nhất 1 ô trống [[1]] trong nội dung.`,
              `Question #${i + 1} (Drag and drop into text) requires at least one [[1]] blank.`
            )
          );
          setOpenMainSections((prev) => ({ ...prev, questions: true }));
          return;
        }
        if (!hasQuestionValidAnswerKey(q)) {
          setFormError(
            tr(
              `Câu hỏi #${i + 1} (Drag and drop into text) cần nhập đủ từ đáp án cho tất cả ô trống.`,
              `Question #${i + 1} (Drag and drop into text) needs answer words for every blank.`
            )
          );
          setOpenMainSections((prev) => ({ ...prev, questions: true }));
          return;
        }
      }
    }

    const preparedQuestions: Omit<QuizQuestion, 'Quiz_ID'>[] = questions.map((q, idx) => {
      const base = {
        Question_ID: q.Question_ID || uid('QQ'),
        Section: q.Section.trim() || 'Chung',
        Prompt: q.Prompt.trim(),
        Image_Data_Url: q.Image_Data_Url || undefined,
        Points: Math.max(0.1, Number(q.Points) || 1),
        Explanation: q.Explanation.trim(),
        Order_Index: idx + 1,
      };

      if (q.Question_Type === 'true_false') {
        const key = q.Correct_Option_Ids[0] === 'false' ? 'false' : 'true';
        return {
          ...base,
          Question_Type: 'true_false',
          Options: [
            { id: 'true', text: 'Đúng' },
            { id: 'false', text: 'Sai' },
          ],
          Correct_Option_Ids: [key],
        };
      }

      if (q.Question_Type === 'short_answer') {
        const accepted = (q.Accepted_Answers || []).map((a) => a.trim()).filter(Boolean);
        return {
          ...base,
          Question_Type: 'short_answer',
          Options: [],
          Correct_Option_Ids: [],
          Accepted_Answers: accepted,
          Case_Sensitive: Boolean(q.Case_Sensitive),
        };
      }

      if (q.Question_Type === 'matching') {
        const pairs: QuizMatchingPair[] = (q.Matching_Pairs || [])
          .filter((p) => p.prompt.trim() && p.match.trim())
          .map((p, pIdx) => ({
            id: p.id || `m${pIdx + 1}`,
            prompt: p.prompt.trim(),
            match: p.match.trim(),
          }));
        const distractors = (q.Matching_Distractors || []).map((d) => d.trim()).filter(Boolean);
        return {
          ...base,
          Question_Type: 'matching',
          Options: [],
          Correct_Option_Ids: [],
          Matching_Pairs: pairs,
          Matching_Distractors: distractors.length > 0 ? distractors : undefined,
        };
      }

      if (q.Question_Type === 'drag_drop_text') {
        const blanks = extractDragDropBlankNumbers(q.Prompt);
        const choices: QuizOption[] = (q.Drag_Drop_Choices || [])
          .map((c, cIdx) => ({ id: c.id || String(cIdx + 1), text: c.text.trim() }))
          .filter((c) => c.text.length > 0);
        return {
          ...base,
          Question_Type: 'drag_drop_text',
          Options: [],
          Correct_Option_Ids: blanks.map((n) => String(n)),
          Drag_Drop_Choices: choices,
        };
      }

      const cleanOpts = q.Options.filter((o) => o.text.trim());
      const validCorrect = q.Correct_Option_Ids.filter((id) => cleanOpts.some((o) => o.id === id));
      return {
        ...base,
        Question_Type: q.Question_Type === 'multiple' && validCorrect.length > 1 ? 'multiple' : 'single',
        Options: cleanOpts,
        Correct_Option_Ids: validCorrect.length > 0 ? validCorrect : [cleanOpts[0].id],
      };
    });

    onSave(
      {
        Course_ID: courseId,
        Title: title.trim(),
        Section_Name: sectionName.trim() || 'Chung',
        Description: description.trim(),
        Open_At: effectiveOpenAt,
        Close_At: effectiveCloseAt,
        Time_Limit_Min: effectiveTimeLimitMin,
        Auto_Submit_On_Expire: autoSubmitOnExpire,
        Max_Attempts: Math.max(0, Number(maxAttempts) || 0),
        Grade_Method: gradeMethod,
        Pass_Score_10: effectivePassScore10,
        Questions_Per_Page: Math.max(0, Number(questionsPerPage) || 0),
        Random_Count: Math.max(0, Number(randomCount) || 0),
        Shuffle_Questions: shuffleQuestions,
        Shuffle_Options: shuffleOptions,
        Allow_Review: allowReview,
        Exam_Mode: examMode,
        Target_Grade_Item_ID: targetGradeItemId || undefined,
      },
      preparedQuestions,
      initialQuiz?.Quiz_ID
    );
  };

  const inpCls =
    'w-full px-3 py-2 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:outline-none focus:border-ueh-teal';

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white dark:bg-slate-900 rounded-[1.5px] border border-[#DFDFDF] dark:border-slate-800 w-full flex flex-col"
    >
      {/* Page Header */}
      <div className="px-5 py-4 bg-[#005F69] dark:bg-[#00444C] text-white flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="text-[11px] font-semibold text-teal-100">
            {tr(
              'Hệ thống Thi trực tuyến · Biên soạn và Thiết lập bài kiểm tra',
              'Online Exam System · Author and Configure Exam'
            )}
          </div>
          <h1 className="text-lg sm:text-xl font-bold truncate mt-0.5">
            {initialQuiz
              ? `${tr('Chỉnh sửa:', 'Edit:')} ${initialQuiz.Title}`
              : tr('Tạo bài thi mới', 'Create New Exam')}
          </h1>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 rounded-[1.5px] border border-white/40 hover:border-[#FFD6BD] hover:text-[#FFD6BD] text-white text-xs font-semibold transition-colors cursor-pointer shrink-0"
        >
          {tr('Quay lại', 'Back')}
        </button>
      </div>

      {/* Summary & Expand/Collapse All Toolbar */}
      <div className="px-5 py-2.5 bg-[#F6F7F8] dark:bg-slate-800/60 border-b border-[#DCDCDC] dark:border-slate-700 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-3 text-xs tabular-nums text-slate-600 dark:text-slate-400">
          <span>
            {tr('Số câu:', 'Questions:')}{' '}
            <strong className="font-semibold text-[#333333] dark:text-slate-200">{questions.length}</strong>
          </span>
          <span className="text-slate-300 dark:text-slate-700">|</span>
          <span>
            {tr('Tổng điểm đề:', 'Total marks:')}{' '}
            <strong className="font-semibold text-ueh-teal dark:text-teal-400">{totalPoints.toFixed(1)}</strong>
          </span>
        </div>

        <button
          type="button"
          onClick={toggleAllMainSections}
          className="text-xs font-semibold text-[#005F69] dark:text-teal-300 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors cursor-pointer"
        >
          {allMainExpanded
            ? tr('Thu gọn tất cả mục', 'Collapse all sections')
            : tr('Mở rộng tất cả mục', 'Expand all sections')}
        </button>
      </div>

      {formError && (
        <div className="mx-5 mt-4 p-3 rounded-[1.5px] bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-xs text-ueh-danger dark:text-red-300 font-semibold flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      {/* Body: 3 Vertical Collapsible Dropdown Sections */}
      <div className="p-5 space-y-4">
        {/* SECTION 1: SMART FILE & TEXT IMPORT */}
        <div className="rounded-[1.5px] border border-[#DFDFDF] dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
          <button
            type="button"
            onClick={() => toggleMainSection('import')}
            aria-expanded={openMainSections.import}
            className={`w-full px-4 py-3 bg-[#F6F7F8] dark:bg-slate-800/80 ${
              openMainSections.import ? 'border-b border-[#DFDFDF] dark:border-slate-700' : ''
            } flex items-center justify-between gap-3 text-left text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer`}
          >
            <span className="flex items-center gap-2 min-w-0">
              {openMainSections.import ? (
                <ChevronDown className="w-4 h-4 shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 shrink-0" />
              )}
              <span className="text-[14px] font-bold truncate">
                {tr('1. Nhập đề từ File / Văn bản', '1. Import File / Text')}
              </span>
            </span>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
              .docx / .pdf / .xml / .txt / CSV
            </span>
          </button>

          {openMainSections.import && (
            <div className="p-4 space-y-4">
              <div className="p-4 rounded-[1.5px] bg-ueh-mint-soft/70 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-slate-700 dark:text-slate-200 space-y-1">
                  <div className="font-bold text-ueh-teal dark:text-teal-300 flex items-center gap-1.5">
                    <FileText className="w-4 h-4" />
                    <span>
                      {tr(
                        'Nhập đề thi từ File Word (.docx), PDF, Text (.txt), CSV, JSON',
                        'Import quizzes from Word (.docx), PDF, Text (.txt), CSV, JSON'
                      )}
                    </span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-300">
                    {lang === 'en' ? (
                      <>
                        Automatically detects <span className="font-semibold">Question 1 / 1.</span>, options{' '}
                        <span className="font-semibold">a/b/c/d</span>, answers marked with{' '}
                        <span className="font-semibold">*</span> / <strong>bold / underlined in Word</strong>, or{' '}
                        <span className="font-semibold">Answer: ...</span> lines and answer key tables.
                      </>
                    ) : (
                      <>
                        Hệ thống tự tách <span className="font-semibold">Câu 1 / 1.</span>, phương án{' '}
                        <span className="font-semibold">a/b/c/d</span>, đáp án đánh dấu{' '}
                        <span className="font-semibold">*</span> / <strong>in đậm / gạch chân trong Word</strong>, hoặc dòng{' '}
                        <span className="font-semibold">Đáp án: ...</span> và bảng đáp án cuối file.
                      </>
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setRawImportText(
                      lang === 'en' ? SAMPLE_IMPORT_TEMPLATE_EN : SAMPLE_IMPORT_TEMPLATE_VI
                    )
                  }
                  className="px-3 py-1.5 rounded-[1.5px] bg-white dark:bg-slate-900 border border-teal-300 dark:border-teal-700 hover:border-[#005F69] text-xs font-semibold text-ueh-teal dark:text-teal-300 hover:text-[#F26522] dark:hover:text-orange-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {tr('Chèn văn bản mẫu', 'Insert sample text')}
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                {/* Dropzone */}
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const file = e.dataTransfer.files?.[0];
                    if (file) void handleFileUpload(file);
                  }}
                  className="lg:col-span-5 rounded-[1.5px] border-2 border-dashed border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 p-5 flex flex-col items-center justify-center text-center gap-3 transition-colors"
                >
                  <div className="w-12 h-12 rounded-[1.5px] bg-ueh-mint-soft dark:bg-teal-950/70 text-ueh-teal dark:text-teal-300 flex items-center justify-center">
                    <FolderUp className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <div className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      {tr('Kéo thả file đề thi vào đây', 'Drag & drop quiz file here')}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400">
                      {tr('Hỗ trợ:', 'Supported:')}{' '}
                      <span className="font-semibold">.xml (Moodle), .docx, .pdf, .txt, .csv, .json</span>
                    </div>
                  </div>
                  <input
                    id="qe-upload-file"
                    name="quizUploadFile"
                    aria-label={tr('Chọn file đề thi từ máy', 'Choose quiz file from computer')}
                    ref={fileInputRef}
                    type="file"
                    accept=".xml,.docx,.pdf,.txt,.md,.csv,.json"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void handleFileUpload(file);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    disabled={isParsingFile}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-4 py-2 rounded-[1.5px] bg-ueh-teal hover:bg-[#004c54] text-white text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                  >
                    {isParsingFile
                      ? tr('Đang đọc file...', 'Reading file...')
                      : tr('Chọn file từ máy', 'Choose file')}
                  </button>

                  <div className="flex items-center gap-3 text-[11px] text-slate-400 pt-1">
                    <span className="inline-flex items-center gap-1">
                      <FileText className="w-3.5 h-3.5" /> XML / Word / PDF / TXT
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FileSpreadsheet className="w-3.5 h-3.5" /> CSV / JSON
                    </span>
                  </div>
                </div>

                {/* Paste raw text */}
                <div className="lg:col-span-7 flex flex-col gap-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="qe-raw-import-text" className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {tr('Hoặc dán nội dung đề thi trực tiếp', 'Or paste quiz content directly')}
                    </label>
                    <div className="inline-flex items-center gap-2 text-xs">
                      <label htmlFor="qe-import-mode-replace" className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          id="qe-import-mode-replace"
                          type="radio"
                          name="importMode"
                          checked={importMode === 'replace'}
                          onChange={() => setImportMode('replace')}
                          className="accent-[#0075FF] cursor-pointer"
                        />
                        <span>{tr('Thay thế đề', 'Replace all')}</span>
                      </label>
                      <label htmlFor="qe-import-mode-append" className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 cursor-pointer">
                        <input
                          id="qe-import-mode-append"
                          type="radio"
                          name="importMode"
                          checked={importMode === 'append'}
                          onChange={() => setImportMode('append')}
                          className="accent-[#0075FF] cursor-pointer"
                        />
                        <span>{tr('Thêm nối tiếp', 'Append')}</span>
                      </label>
                    </div>
                  </div>
                  <textarea
                    id="qe-raw-import-text"
                    name="rawImportText"
                    rows={8}
                    value={rawImportText}
                    onChange={(e) => setRawImportText(e.target.value)}
                    placeholder={tr(
                      `Dán câu hỏi dạng:\nCâu 1: Nội dung câu hỏi...\na. Đáp án A\n*b. Đáp án B (hoặc ghi Đáp án: B ở dưới)\nc. Đáp án C\nd. Đáp án D`,
                      `Paste questions such as:\nQuestion 1: Question prompt...\na. Option A\n*b. Option B (or Answer: B below)\nc. Option C\nd. Option D`
                    )}
                    className={`${inpCls} text-xs leading-relaxed flex-1`}
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={handleParseText}
                      disabled={!rawImportText.trim()}
                      className="px-4 py-2 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] disabled:hover:bg-[#7AB800] text-white text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {tr('Phân tích văn bản', 'Parse text')}
                    </button>
                  </div>
                </div>
              </div>

              {parseFeedback && (
                <div
                  className={`p-4 rounded-[1.5px] border text-xs space-y-3 ${
                    parseFeedback.tone === 'err'
                      ? 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800 text-ueh-danger dark:text-red-300'
                      : parseFeedback.tone === 'warn'
                      ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                      : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="font-bold flex items-center gap-1.5">
                      {parseFeedback.tone === 'err' ? (
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                      ) : (
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                      )}
                      <span>{parseFeedback.message}</span>
                    </div>
                    {pendingDrafts && pendingDrafts.length > 0 && (
                      <button
                        type="button"
                        onClick={applyPendingDrafts}
                        className="px-3.5 py-1.5 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] text-white font-bold text-xs transition-colors whitespace-nowrap cursor-pointer"
                      >
                        {tr(
                          `Áp dụng ${pendingDrafts.length} câu vào đề (${importMode === 'replace' ? 'Thay thế' : 'Thêm nối tiếp'})`,
                          `Apply ${pendingDrafts.length} questions (${importMode === 'replace' ? 'Replace' : 'Append'})`
                        )}
                      </button>
                    )}
                  </div>

                  {parseFeedback.missingKeys && parseFeedback.missingKeys > 0 ? (
                    <div>
                      {lang === 'en' ? (
                        <>
                          Note: {parseFeedback.missingKeys} question(s) have no detected answer key; after clicking{' '}
                          <strong>Apply</strong>, you can mark their answers in the{' '}
                          <strong>Questions and Structure</strong> section.
                        </>
                      ) : (
                        <>
                          Lưu ý: có {parseFeedback.missingKeys} câu chưa tìm thấy đáp án đúng trong file; sau khi bấm{' '}
                          <strong>Áp dụng</strong>, bạn có thể tích chọn nhanh đáp án ở mục{' '}
                          <strong>Câu hỏi và Cấu trúc</strong>.
                        </>
                      )}
                    </div>
                  ) : null}

                  {pendingDrafts && pendingDrafts.length > 0 && (
                    <div className="max-h-48 overflow-y-auto bg-white/80 dark:bg-slate-900/80 rounded-[1.5px] border border-black/10 dark:border-white/10 divide-y divide-slate-200 dark:divide-slate-800">
                      {pendingDrafts.slice(0, 8).map((q, i) => (
                        <div key={i} className="p-2.5 text-slate-800 dark:text-slate-200 space-y-1">
                          <div className="font-semibold">
                            {tr('Câu', 'Question')} {i + 1} ({getQuestionTypeLabel(q.Question_Type, lang)}):{' '}
                            <MathText inline text={q.Prompt} />
                          </div>
                          {q.Image_Data_Url && (
                            <img
                              src={q.Image_Data_Url}
                              alt={tr(`Ảnh câu ${i + 1}`, `Question ${i + 1} image`)}
                              className="max-h-24 object-contain border border-[#DCDCDC] dark:border-slate-700 bg-white rounded-[1.5px]"
                            />
                          )}
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {q.Question_Type === 'short_answer' ? (
                              <strong className="text-emerald-700 dark:text-emerald-400">
                                {tr('Đáp án chấp nhận:', 'Accepted answers:')}{' '}
                                {(q.Accepted_Answers || []).join(' | ') || tr('Chưa rõ', 'Unclear')}
                              </strong>
                            ) : q.Question_Type === 'matching' ? (
                              <strong className="text-emerald-700 dark:text-emerald-400">
                                {(q.Matching_Pairs || []).length} {tr('cặp ghép đôi', 'matching pairs')}
                              </strong>
                            ) : q.Question_Type === 'drag_drop_text' ? (
                              <strong className="text-emerald-700 dark:text-emerald-400">
                                {(q.Drag_Drop_Choices || []).length} {tr('thẻ từ kéo thả', 'drag-drop word chips')}
                              </strong>
                            ) : (
                              <>
                                {q.Options.map((o, idx) => (
                                  <span key={o.id}>
                                    {idx > 0 ? ' | ' : ''}
                                    {o.id}. <MathText inline text={o.text} />
                                  </span>
                                ))}{' '}
                                ·{' '}
                                <strong className={q.Correct_Option_Ids.length > 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-ueh-orange'}>
                                  {tr('Đáp án:', 'Answer:')}{' '}
                                  {q.Correct_Option_Ids.length > 0
                                    ? q.Correct_Option_Ids.join(', ').toUpperCase()
                                    : tr('Chưa rõ', 'Unclear')}
                                </strong>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                      {pendingDrafts.length > 8 && (
                        <div className="p-2 text-center text-[11px] text-slate-500">
                          {tr(
                            `... và ${pendingDrafts.length - 8} câu nữa`,
                            `... and ${pendingDrafts.length - 8} more questions`
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* SECTION 2: QUESTIONS & STRUCTURE EDITOR */}
        <div className="rounded-[1.5px] border border-[#DFDFDF] dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
          <button
            type="button"
            onClick={() => toggleMainSection('questions')}
            aria-expanded={openMainSections.questions}
            className={`w-full px-4 py-3 bg-[#F6F7F8] dark:bg-slate-800/80 ${
              openMainSections.questions ? 'border-b border-[#DFDFDF] dark:border-slate-700' : ''
            } flex items-center justify-between gap-3 text-left text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer`}
          >
            <span className="flex items-center gap-2 min-w-0">
              {openMainSections.questions ? (
                <ChevronDown className="w-4 h-4 shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 shrink-0" />
              )}
              <span className="text-[14px] font-bold truncate">
                {tr('2. Câu hỏi và Cấu trúc', '2. Questions and Structure')}
              </span>
            </span>
            <span className="text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
              {questions.length} {tr('câu', questions.length === 1 ? 'question' : 'questions')} ·{' '}
              {totalPoints.toFixed(1)} {tr('điểm', 'pts')}
            </span>
          </button>

          {openMainSections.questions && (
            <div className="p-4 space-y-4">
              {/* Prominent Layout Switcher right in Structure section */}
              <div className="p-3 bg-[#F2F2F2] dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 rounded-[1.5px]">
                <div className="text-xs font-bold text-slate-800 dark:text-slate-100">
                  {tr('Hiển thị đề khi thí sinh làm bài:', 'Question display during attempt:')}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {(
                    [
                      [0, tr('Hiện hết câu toàn trang', 'All questions on one page')],
                      [1, tr('Hiện mỗi trang 1 câu', '1 question per page')],
                      [5, tr('5 câu / trang', '5 per page')],
                      [10, tr('10 câu / trang', '10 per page')],
                    ] as const
                  ).map(([val, label]) => {
                    const active = questionsPerPage === val;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setQuestionsPerPage(val)}
                        className={`px-3 py-1.5 rounded-[1.5px] border text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-ueh-teal text-white border-ueh-teal'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-600 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap items-center gap-3 tabular-nums">
                  <span>
                    {tr('Số câu:', 'Questions:')}{' '}
                    <strong className="text-ueh-teal dark:text-teal-400">{questions.length}</strong>
                  </span>
                  <span>
                    {tr('Tổng điểm:', 'Total marks:')} <strong>{totalPoints.toFixed(2)}</strong>
                  </span>
                  {missingKeyCount > 0 && (
                    <span className="text-ueh-orange font-semibold">
                      ({missingKeyCount}{' '}
                      {tr('câu chưa đặt đáp án đúng', 'questions missing answer keys')})
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={equalizePointsTo10}
                    className="px-2.5 py-1.5 rounded-[1.5px] border border-slate-300 dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    {tr('Chia đều hệ 10', 'Split evenly out of 10')}
                  </button>
                  <button
                    type="button"
                    onClick={resetPointsToOne}
                    className="px-2.5 py-1.5 rounded-[1.5px] border border-slate-300 dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                  >
                    {tr('Mỗi câu 1.0đ', '1.0 pt each')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPickedNewQuestionType('single');
                      setQuestionTypePickerOpen(true);
                    }}
                    className="px-3 py-1.5 rounded-[1.5px] bg-ueh-teal hover:bg-[#004c54] text-white text-xs font-semibold transition-colors cursor-pointer"
                  >
                    {tr('Thêm câu hỏi', 'Add question')}
                  </button>
                </div>
              </div>

              {questions.length === 0 ? (
                <div className="py-12 text-center border border-dashed border-slate-300 dark:border-slate-700 rounded-[1.5px] space-y-3">
                  <div className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    {tr('Chưa có câu hỏi nào trong đề thi', 'No questions in this quiz yet')}
                  </div>
                  <div className="flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={() => setOpenMainSections((prev) => ({ ...prev, import: true }))}
                      className="px-3.5 py-2 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      {tr('Tải file lên', 'Upload file')}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPickedNewQuestionType('single');
                        setQuestionTypePickerOpen(true);
                      }}
                      className="px-3.5 py-2 rounded-[1.5px] bg-ueh-teal hover:bg-[#004c54] text-white text-xs font-bold transition-colors cursor-pointer"
                    >
                      {tr('Chọn dạng câu hỏi và Soạn thủ công', 'Choose question type and Author')}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {questions.map((q, qIdx) => {
                    const hasKey = hasQuestionValidAnswerKey(q);
                    return (
                      <div
                        key={q.Question_ID || qIdx}
                        className={`rounded-[1.5px] border overflow-hidden ${
                          hasKey
                            ? 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900'
                            : 'border-ueh-orange bg-orange-50/30 dark:bg-orange-950/20'
                        }`}
                      >
                        {/* Moodle-style Question Editor Header */}
                        <div className="px-4 py-2.5 bg-[#F2F2F2] dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">
                              {tr('Câu Hỏi', 'Question')} {qIdx + 1}
                            </span>
                            <input
                              id={`qe-q-section-${qIdx}`}
                              name={`questionSection_${qIdx}`}
                              aria-label={tr(`Phần / Chương câu ${qIdx + 1}`, `Question ${qIdx + 1} section`)}
                              type="text"
                              autoComplete="off"
                              value={q.Section}
                              onChange={(e) => updateQuestion(qIdx, { Section: e.target.value })}
                              placeholder={tr('Phần / Chương', 'Section / Chapter')}
                              className="px-2 py-1 rounded-[1.5px] border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs w-36 focus:border-ueh-teal focus:outline-none"
                            />
                            <select
                              id={`qe-q-type-${qIdx}`}
                              name={`questionType_${qIdx}`}
                              aria-label={tr(`Loại câu hỏi ${qIdx + 1}`, `Question ${qIdx + 1} type`)}
                              value={q.Question_Type}
                              onChange={(e) => {
                                const nextType = e.target.value as QuizQuestionType;
                                updateQuestion(qIdx, convertDraftToQuestionType(q, nextType));
                              }}
                              className="px-2 py-1 rounded-[1.5px] border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs focus:border-ueh-teal focus:outline-none"
                            >
                              <option value="single">{tr('1 đáp án đúng', 'Single choice')}</option>
                              <option value="multiple">{tr('Nhiều đáp án đúng', 'Multiple choice')}</option>
                              <option value="true_false">{tr('Đúng/Sai', 'True/False')}</option>
                              <option value="matching">Matching</option>
                              <option value="short_answer">Short answer</option>
                              <option value="drag_drop_text">Drag and drop into text</option>
                            </select>
                            <div className="inline-flex items-center gap-1">
                              <label htmlFor={`qe-q-points-${qIdx}`} className="text-slate-500 dark:text-slate-400">{tr('Điểm:', 'Marks:')}</label>
                              <input
                                id={`qe-q-points-${qIdx}`}
                                name={`questionPoints_${qIdx}`}
                                type="number"
                                min={0.1}
                                max={100}
                                step={0.25}
                                value={q.Points}
                                onChange={(e) =>
                                  updateQuestion(qIdx, { Points: Math.max(0.1, Number(e.target.value) || 1) })
                                }
                                className="w-16 px-2 py-1 rounded-[1.5px] border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 tabular-nums text-right focus:border-ueh-teal focus:outline-none"
                              />
                            </div>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveQuestion(qIdx, -1)}
                              disabled={qIdx === 0}
                              className="p-1 rounded-[1.5px] text-slate-600 dark:text-slate-300 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors disabled:opacity-35 cursor-pointer"
                              title={tr('Lên', 'Move up')}
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveQuestion(qIdx, 1)}
                              disabled={qIdx === questions.length - 1}
                              className="p-1 rounded-[1.5px] text-slate-600 dark:text-slate-300 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors disabled:opacity-35 cursor-pointer"
                              title={tr('Xuống', 'Move down')}
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeQuestion(qIdx)}
                              className="p-1 rounded-[1.5px] text-slate-400 hover:text-ueh-danger transition-colors cursor-pointer"
                              title={tr('Xóa câu', 'Delete question')}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="p-4 space-y-3">
                          <div className="space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                              <span className="text-slate-500 dark:text-slate-400">
                                {lang === 'en' ? (
                                  <>
                                    Supports direct image paste (<strong className="font-semibold">Ctrl+V</strong>) and LaTeX{' '}
                                    <code className="px-1 bg-slate-100 dark:bg-slate-800">$...$</code> /{' '}
                                    <code className="px-1 bg-slate-100 dark:bg-slate-800">$$...$$</code>
                                  </>
                                ) : (
                                  <>
                                    Hỗ trợ dán ảnh trực tiếp (<strong className="font-semibold">Ctrl+V</strong>) và công thức{' '}
                                    <code className="px-1 bg-slate-100 dark:bg-slate-800">$...$</code> /{' '}
                                    <code className="px-1 bg-slate-100 dark:bg-slate-800">$$...$$</code>
                                  </>
                                )}
                              </span>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <input
                                  id={`qe-q-img-${qIdx}`}
                                  name={`questionImage_${qIdx}`}
                                  aria-label={tr(`Chèn ảnh cho câu ${qIdx + 1}`, `Insert image for question ${qIdx + 1}`)}
                                  ref={(el) => {
                                    questionImageInputRefs.current[qIdx] = el;
                                  }}
                                  type="file"
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) void applyImageToQuestion(qIdx, file);
                                    e.target.value = '';
                                  }}
                                />
                                <button
                                  type="button"
                                  onClick={() => questionImageInputRefs.current[qIdx]?.click()}
                                  className="px-2 py-1 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
                                >
                                  {q.Image_Data_Url
                                    ? tr('Đổi ảnh', 'Replace image')
                                    : tr('Chèn ảnh', 'Insert image')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenFormulaIdx((prev) => (prev === qIdx ? null : qIdx))
                                  }
                                  className={`px-2 py-1 rounded-[1.5px] border font-semibold transition-colors cursor-pointer ${
                                    openFormulaIdx === qIdx
                                      ? 'bg-[#005F69] text-white border-[#005F69]'
                                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300'
                                  }`}
                                >
                                  {tr('Công thức', 'Formula')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setPreviewQuestionMap((prev) => ({
                                      ...prev,
                                      [qIdx]: !prev[qIdx],
                                    }))
                                  }
                                  className={`px-2 py-1 rounded-[1.5px] border font-semibold transition-colors cursor-pointer ${
                                    previewQuestionMap[qIdx]
                                      ? 'bg-[#F26522] text-white border-[#F26522]'
                                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300'
                                  }`}
                                >
                                  {tr('Xem trước', 'Preview')}
                                </button>
                                {q.Question_Type === 'drag_drop_text' && (
                                  <button
                                    type="button"
                                    onClick={() => insertBlankTokenIntoPrompt(qIdx)}
                                    className="px-2 py-1 rounded-[1.5px] border border-[#005F69] bg-[#EDF6F5] dark:bg-teal-950/40 text-[#005F69] dark:text-teal-300 hover:text-[#F26522] hover:border-[#F26522] dark:hover:text-orange-400 font-semibold transition-colors cursor-pointer"
                                  >
                                    {tr('Chèn ô trống [[N]]', 'Insert blank [[N]]')}
                                  </button>
                                )}
                              </div>
                            </div>

                            {openFormulaIdx === qIdx && (
                              <div className="p-2.5 border border-[#BCE0DC] dark:border-teal-800 bg-[#EDF6F5] dark:bg-teal-950/40 space-y-1.5 rounded-[1.5px]">
                                <div className="text-[11px] font-bold text-[#005F69] dark:text-teal-300">
                                  {tr(
                                    'Bấm để chèn nhanh công thức LaTeX ($...$) vào câu hỏi:',
                                    'Click to insert a LaTeX expression ($...$) into the prompt:'
                                  )}
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                  {MATH_PRESETS.map((preset) => (
                                    <button
                                      key={preset.label}
                                      type="button"
                                      onClick={() => insertMathPresetIntoPrompt(qIdx, preset.latex)}
                                      className="px-2 py-1 rounded-[1.5px] bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 text-[11px] font-semibold text-slate-800 dark:text-slate-100 transition-colors cursor-pointer"
                                      title={preset.latex}
                                    >
                                      {preset.preview} · {preset.label}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}

                            <textarea
                              id={`qe-q-prompt-${qIdx}`}
                              name={`questionPrompt_${qIdx}`}
                              aria-label={tr(`Nội dung câu hỏi ${qIdx + 1}`, `Question ${qIdx + 1} prompt`)}
                              ref={(el) => {
                                promptInputRefs.current[qIdx] = el;
                              }}
                              rows={2}
                              value={q.Prompt}
                              onChange={(e) => {
                                const val = e.target.value;
                                if (q.Question_Type === 'drag_drop_text') {
                                  const blanks = extractDragDropBlankNumbers(val);
                                  const existingChoices = [...(q.Drag_Drop_Choices || [])];
                                  for (const bNum of blanks) {
                                    const bId = String(bNum);
                                    if (!existingChoices.some((c) => c.id === bId)) {
                                      existingChoices.push({ id: bId, text: '' });
                                    }
                                  }
                                  updateQuestion(qIdx, {
                                    Prompt: val,
                                    Drag_Drop_Choices: existingChoices,
                                    Correct_Option_Ids: blanks.map((n) => String(n)),
                                  });
                                } else {
                                  updateQuestion(qIdx, { Prompt: val });
                                }
                              }}
                              onPaste={(e) => handlePromptPaste(qIdx, e)}
                              placeholder={
                                q.Question_Type === 'drag_drop_text'
                                  ? tr(
                                      'Nhập đoạn văn có đánh dấu ô trống [[1]], [[2]]... (VD: Thủ đô của Việt Nam là [[1]]).',
                                      'Enter a passage with blanks [[1]], [[2]]... (e.g. The capital of Vietnam is [[1]]).'
                                    )
                                  : tr(
                                      'Nhập nội dung câu hỏi... (Dán ảnh Ctrl+V hoặc gõ $công thức$)',
                                      'Enter question prompt... (Paste image Ctrl+V or type $formula$)'
                                    )
                              }
                              className={`${inpCls} text-sm`}
                            />

                            {questionImgError[qIdx] && (
                              <div className="text-[11px] font-semibold text-ueh-danger">
                                {questionImgError[qIdx]}
                              </div>
                            )}

                            {q.Image_Data_Url && (
                              <div className="p-2 border border-[#DCDCDC] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-950 inline-flex flex-col gap-1.5 max-w-full rounded-[1.5px]">
                                <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500">
                                  <span>{tr('Ảnh minh họa câu hỏi', 'Question illustration')}</span>
                                  <button
                                    type="button"
                                    onClick={() => updateQuestion(qIdx, { Image_Data_Url: undefined })}
                                    className="text-ueh-danger hover:text-red-700 dark:hover:text-red-300 font-semibold transition-colors cursor-pointer"
                                  >
                                    {tr('Xóa ảnh', 'Remove image')}
                                  </button>
                                </div>
                                <img
                                  src={q.Image_Data_Url}
                                  alt={tr(`Minh họa câu ${qIdx + 1}`, `Question ${qIdx + 1} illustration`)}
                                  className="max-h-56 max-w-full object-contain border border-[#E5E5E5] bg-white rounded-[1.5px]"
                                />
                              </div>
                            )}

                            {previewQuestionMap[qIdx] && (
                              <div className="p-3 border border-[#DCDCDC] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-800/40 space-y-2 text-xs rounded-[1.5px]">
                                <div className="font-bold text-[#005F69] dark:text-teal-300">
                                  {tr('Xem trước hiển thị thí sinh', 'Student view preview')} (
                                  {getQuestionTypeLabel(q.Question_Type, lang)}):
                                </div>
                                <div className="text-[13px] text-slate-800 dark:text-slate-100 leading-relaxed">
                                  <MathText text={q.Prompt || tr('Chưa nhập nội dung câu hỏi', 'No question prompt entered')} />
                                </div>
                                {q.Image_Data_Url && (
                                  <img
                                    src={q.Image_Data_Url}
                                    alt={tr('Preview câu hỏi', 'Question preview')}
                                    className="max-h-48 object-contain border border-[#DCDCDC] bg-white rounded-[1.5px]"
                                  />
                                )}
                                {(q.Question_Type === 'single' || q.Question_Type === 'multiple' || q.Question_Type === 'true_false') && (
                                  <div className="space-y-1 pl-2">
                                    {q.Options.filter((o) => o.text.trim()).map((o) => {
                                      const optDisplay =
                                        q.Question_Type === 'true_false'
                                          ? o.id === 'true'
                                            ? tr('Đúng', 'True')
                                            : o.id === 'false'
                                            ? tr('Sai', 'False')
                                            : o.text
                                          : o.text;
                                      return (
                                        <div key={o.id} className="text-slate-700 dark:text-slate-200">
                                          {q.Question_Type !== 'true_false' && <strong>{o.id}. </strong>}
                                          <MathText inline text={optDisplay} />
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                                {q.Question_Type === 'matching' && (
                                  <div className="space-y-1 pl-2">
                                    {(q.Matching_Pairs || []).map((p, pIdx) => (
                                      <div key={p.id || pIdx} className="flex items-center gap-2 text-slate-700 dark:text-slate-200">
                                        <span>{p.prompt || tr(`Vế trái #${pIdx + 1}`, `Left item #${pIdx + 1}`)}</span>
                                        <span className="text-slate-400">→</span>
                                        <span className="px-2 py-0.5 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 rounded-[1.5px]">
                                          {p.match || tr('Chọn...', 'Choose...')}
                                        </span>
                                      </div>
                                    ))}
                                  </div>
                                )}
                                {q.Question_Type === 'short_answer' && (
                                  <div className="pl-2 text-slate-600 dark:text-slate-300">
                                    {tr('Ô nhập câu trả lời · Đáp án đúng:', 'Text input · Correct answer:')}{' '}
                                    <strong>{(q.Accepted_Answers || []).filter(Boolean).join(' / ') || tr('Chưa đặt', 'Not set')}</strong>
                                  </div>
                                )}
                                {q.Question_Type === 'drag_drop_text' && (
                                  <div className="pl-2 flex flex-wrap gap-1.5">
                                    {(q.Drag_Drop_Choices || []).filter((c) => c.text.trim()).map((c) => (
                                      <span key={c.id} className="px-2 py-0.5 border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 rounded-[1.5px]">
                                        [{c.id}] {c.text}
                                      </span>
                                    ))}
                                  </div>
                                )}
                                {q.Explanation && (
                                  <div className="pt-1 text-[11.5px] text-slate-600 dark:text-slate-300 border-t border-slate-200 dark:border-slate-700">
                                    <strong>{tr('Giải thích:', 'Explanation:')}</strong> <MathText inline text={q.Explanation} />
                                  </div>
                                )}
                              </div>
                            )}
                          </div>

                          {/* TYPE-SPECIFIC ANSWER EDITORS */}
                          {q.Question_Type === 'true_false' && (
                            <div className="space-y-2 p-3 border border-[#E5E5E5] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-800/40 rounded-[1.5px]">
                              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                {tr('Chọn đáp án đúng cho câu hỏi Đúng/Sai:', 'Select the correct answer for True/False:')}
                              </div>
                              <div className="flex flex-wrap items-center gap-4">
                                {[
                                  { id: 'true', text: tr('Đúng', 'True') },
                                  { id: 'false', text: tr('Sai', 'False') },
                                ].map((tfOpt) => {
                                  const checked = (q.Correct_Option_Ids[0] || 'true') === tfOpt.id;
                                  return (
                                    <label
                                      key={tfOpt.id}
                                      htmlFor={`qe-tf-${qIdx}-${tfOpt.id}`}
                                      className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-[1.5px] border text-xs font-semibold cursor-pointer transition-colors ${
                                        checked
                                          ? 'border-emerald-500 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-900 dark:text-emerald-200'
                                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                                      }`}
                                    >
                                      <input
                                        id={`qe-tf-${qIdx}-${tfOpt.id}`}
                                        type="radio"
                                        name={`tf_correct_${q.Question_ID || qIdx}`}
                                        checked={checked}
                                        onChange={() =>
                                          updateQuestion(qIdx, {
                                            Options: [
                                              { id: 'true', text: 'Đúng' },
                                              { id: 'false', text: 'Sai' },
                                            ],
                                            Correct_Option_Ids: [tfOpt.id],
                                          })
                                        }
                                        className="w-4 h-4 accent-[#0075FF] cursor-pointer"
                                      />
                                      <span>{tfOpt.text}</span>
                                    </label>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {q.Question_Type === 'matching' && (
                            <div className="space-y-3 p-3 border border-[#E5E5E5] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-800/40 rounded-[1.5px]">
                              <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                {tr(
                                  'Các cặp ghép đôi (Vế trái ↔ Đáp án đúng tương ứng):',
                                  'Matching pairs (Left prompt ↔ Corresponding answer):'
                                )}
                              </div>
                              <div className="space-y-2">
                                {(q.Matching_Pairs || []).map((pair, pairIdx) => (
                                  <div key={pair.id || pairIdx} className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr_auto] items-center gap-2">
                                    <input
                                      id={`qe-match-prompt-${qIdx}-${pairIdx}`}
                                      name={`matchPrompt_${qIdx}_${pairIdx}`}
                                      aria-label={tr(`Vế trái cặp ${pairIdx + 1}`, `Matching prompt ${pairIdx + 1}`)}
                                      type="text"
                                      autoComplete="off"
                                      value={pair.prompt}
                                      onChange={(e) => {
                                        const nextPairs = (q.Matching_Pairs || []).map((p, i) =>
                                          i === pairIdx ? { ...p, prompt: e.target.value } : p
                                        );
                                        updateQuestion(qIdx, { Matching_Pairs: nextPairs });
                                      }}
                                      placeholder={tr(`Câu dẫn / Vế trái #${pairIdx + 1}...`, `Prompt / Left item #${pairIdx + 1}...`)}
                                      className="px-2.5 py-1.5 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-ueh-teal"
                                    />
                                    <span className="hidden sm:inline text-slate-400 text-xs">↔</span>
                                    <input
                                      id={`qe-match-ans-${qIdx}-${pairIdx}`}
                                      name={`matchAnswer_${qIdx}_${pairIdx}`}
                                      aria-label={tr(`Đáp án ghép cặp ${pairIdx + 1}`, `Matching answer ${pairIdx + 1}`)}
                                      type="text"
                                      autoComplete="off"
                                      value={pair.match}
                                      onChange={(e) => {
                                        const nextPairs = (q.Matching_Pairs || []).map((p, i) =>
                                          i === pairIdx ? { ...p, match: e.target.value } : p
                                        );
                                        updateQuestion(qIdx, { Matching_Pairs: nextPairs });
                                      }}
                                      placeholder={tr(`Đáp án ghép đúng #${pairIdx + 1}...`, `Matching answer #${pairIdx + 1}...`)}
                                      className="px-2.5 py-1.5 rounded-[1.5px] border border-emerald-400/80 bg-emerald-50/40 dark:bg-emerald-950/20 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-ueh-teal"
                                    />
                                    {(q.Matching_Pairs || []).length > 2 ? (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const nextPairs = (q.Matching_Pairs || []).filter((_, i) => i !== pairIdx);
                                          updateQuestion(qIdx, { Matching_Pairs: nextPairs });
                                        }}
                                        className="p-1 text-slate-400 hover:text-ueh-danger cursor-pointer"
                                        title={tr('Xóa cặp ghép', 'Remove pair')}
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    ) : (
                                      <span className="w-5" />
                                    )}
                                  </div>
                                ))}
                              </div>
                              <div className="flex flex-wrap items-center gap-4 pt-1">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextPairs = [
                                      ...(q.Matching_Pairs || []),
                                      { id: uid('MP'), prompt: '', match: '' },
                                    ];
                                    updateQuestion(qIdx, { Matching_Pairs: nextPairs });
                                  }}
                                  className="text-xs font-semibold text-ueh-teal dark:text-teal-400 hover:text-[#d95314] cursor-pointer"
                                >
                                  {tr('+ Thêm cặp ghép', '+ Add matching pair')}
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateQuestion(qIdx, {
                                      Matching_Distractors: [...(q.Matching_Distractors || []), ''],
                                    })
                                  }
                                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#005F69] cursor-pointer"
                                >
                                  {tr('+ Thêm phương án nhiễu', '+ Add distractor option')}
                                </button>
                              </div>
                              {(q.Matching_Distractors || []).length > 0 && (
                                <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-700">
                                  <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                    {tr('Phương án nhiễu thêm vào danh sách chọn:', 'Extra distractors added to dropdown:')}
                                  </div>
                                  {(q.Matching_Distractors || []).map((dist, dIdx) => (
                                    <div key={dIdx} className="flex items-center gap-2">
                                      <input
                                        id={`qe-match-dist-${qIdx}-${dIdx}`}
                                        name={`matchDistractor_${qIdx}_${dIdx}`}
                                        aria-label={tr(`Phương án nhiễu ${dIdx + 1}`, `Distractor ${dIdx + 1}`)}
                                        type="text"
                                        autoComplete="off"
                                        value={dist}
                                        onChange={(e) => {
                                          const nextD = (q.Matching_Distractors || []).map((val, i) =>
                                            i === dIdx ? e.target.value : val
                                          );
                                          updateQuestion(qIdx, { Matching_Distractors: nextD });
                                        }}
                                        placeholder={tr(`Phương án nhiễu #${dIdx + 1}...`, `Distractor #${dIdx + 1}...`)}
                                        className="flex-1 px-2.5 py-1.5 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:outline-none focus:border-ueh-teal"
                                      />
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const nextD = (q.Matching_Distractors || []).filter((_, i) => i !== dIdx);
                                          updateQuestion(qIdx, { Matching_Distractors: nextD });
                                        }}
                                        className="p-1 text-slate-400 hover:text-ueh-danger cursor-pointer"
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}

                          {q.Question_Type === 'short_answer' && (
                            <div className="space-y-2.5 p-3 border border-[#E5E5E5] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-800/40 rounded-[1.5px]">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                  {tr('Các đáp án đúng được chấp nhận:', 'Accepted correct answers:')}
                                </span>
                                <label htmlFor={`qe-case-sens-${qIdx}`} className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                                  <input
                                    id={`qe-case-sens-${qIdx}`}
                                    name={`caseSensitive_${qIdx}`}
                                    type="checkbox"
                                    checked={Boolean(q.Case_Sensitive)}
                                    onChange={(e) => updateQuestion(qIdx, { Case_Sensitive: e.target.checked })}
                                    className="accent-[#0075FF] cursor-pointer"
                                  />
                                  <span>{tr('Phân biệt chữ HOA / thường', 'Case sensitive')}</span>
                                </label>
                              </div>
                              <div className="space-y-1.5">
                                {(q.Accepted_Answers && q.Accepted_Answers.length > 0 ? q.Accepted_Answers : ['']).map((ansStr, aIdx) => (
                                  <div key={aIdx} className="flex items-center gap-2">
                                    <label htmlFor={`qe-short-ans-${qIdx}-${aIdx}`} className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 w-16 shrink-0">
                                      {tr('Đáp án', 'Answer')} {aIdx + 1}:
                                    </label>
                                    <input
                                      id={`qe-short-ans-${qIdx}-${aIdx}`}
                                      name={`shortAnswer_${qIdx}_${aIdx}`}
                                      type="text"
                                      autoComplete="off"
                                      value={ansStr}
                                      onChange={(e) => {
                                        const baseList =
                                          q.Accepted_Answers && q.Accepted_Answers.length > 0
                                            ? q.Accepted_Answers
                                            : [''];
                                        const nextAcc = baseList.map((v, i) => (i === aIdx ? e.target.value : v));
                                        updateQuestion(qIdx, { Accepted_Answers: nextAcc });
                                      }}
                                      placeholder={tr('Nhập từ hoặc cụm từ đáp án chính xác...', 'Enter exact answer word or phrase...')}
                                      className="flex-1 px-2.5 py-1.5 rounded-[1.5px] border border-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-ueh-teal"
                                    />
                                    {(q.Accepted_Answers || []).length > 1 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const nextAcc = (q.Accepted_Answers || []).filter((_, i) => i !== aIdx);
                                          updateQuestion(qIdx, { Accepted_Answers: nextAcc });
                                        }}
                                        className="p-1 text-slate-400 hover:text-ueh-danger cursor-pointer"
                                        title={tr('Xóa đáp án', 'Remove answer')}
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                ))}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  updateQuestion(qIdx, {
                                    Accepted_Answers: [
                                      ...(q.Accepted_Answers && q.Accepted_Answers.length > 0
                                        ? q.Accepted_Answers
                                        : ['']),
                                      '',
                                    ],
                                  })
                                }
                                className="text-xs font-semibold text-ueh-teal dark:text-teal-400 hover:text-[#d95314] cursor-pointer"
                              >
                                {tr('+ Thêm đáp án đúng tương đương', '+ Add alternative accepted answer')}
                              </button>
                            </div>
                          )}

                          {q.Question_Type === 'drag_drop_text' && (() => {
                            const blanks = extractDragDropBlankNumbers(q.Prompt);
                            const blankIdSet = new Set(blanks.map((n) => String(n)));
                            const choices = q.Drag_Drop_Choices || [];
                            const distractors = choices.filter((c) => !blankIdSet.has(c.id));

                            const upsertChoiceText = (choiceId: string, newText: string) => {
                              const exists = choices.some((c) => c.id === choiceId);
                              const nextChoices = exists
                                ? choices.map((c) => (c.id === choiceId ? { ...c, text: newText } : c))
                                : [...choices, { id: choiceId, text: newText }];
                              updateQuestion(qIdx, {
                                Drag_Drop_Choices: nextChoices,
                                Correct_Option_Ids: blanks.map((n) => String(n)),
                              });
                            };

                            return (
                              <div className="space-y-3 p-3 border border-[#E5E5E5] dark:border-slate-700 bg-[#FAFAFA] dark:bg-slate-800/40 rounded-[1.5px]">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                                    {lang === 'en' ? (
                                      <>
                                        Correct words for each blank (use <code className="px-1 bg-slate-200 dark:bg-slate-700">[[1]]</code>,{' '}
                                        <code className="px-1 bg-slate-200 dark:bg-slate-700">[[2]]</code> markers in the prompt):
                                      </>
                                    ) : (
                                      <>
                                        Từ/cụm từ đúng cho từng ô trống (dùng ký hiệu <code className="px-1 bg-slate-200 dark:bg-slate-700">[[1]]</code>,{' '}
                                        <code className="px-1 bg-slate-200 dark:bg-slate-700">[[2]]</code> trong câu hỏi):
                                      </>
                                    )}
                                  </span>
                                </div>

                                {blanks.length === 0 ? (
                                  <div className="text-xs text-ueh-orange font-semibold">
                                    {tr(
                                      'Chưa có ô trống nào trong nội dung câu hỏi. Hãy bấm “+ Chèn ô trống [[N]]” ở trên để tạo vị trí kéo thả.',
                                      'No blanks in the prompt yet. Click “+ Insert blank [[N]]” above to add drop zones.'
                                    )}
                                  </div>
                                ) : (
                                  <div className="space-y-1.5">
                                    {blanks.map((bNum) => {
                                      const idStr = String(bNum);
                                      const val = choices.find((c) => c.id === idStr)?.text || '';
                                      return (
                                        <div key={idStr} className="flex items-center gap-2">
                                          <span className="px-2 py-1 bg-[#005F69] text-white text-[11px] font-bold shrink-0 rounded-[1.5px]">
                                            [[{bNum}]]
                                          </span>
                                          <input
                                            id={`qe-dnd-blank-${qIdx}-${idStr}`}
                                            name={`dndBlank_${qIdx}_${idStr}`}
                                            aria-label={tr(`Từ đúng cho ô trống [[${bNum}]]`, `Correct word for blank [[${bNum}]]`)}
                                            type="text"
                                            autoComplete="off"
                                            value={val}
                                            onChange={(e) => upsertChoiceText(idStr, e.target.value)}
                                            placeholder={tr(`Nhập từ đúng cho ô trống [[${bNum}]]...`, `Enter answer word for [[${bNum}]]...`)}
                                            className="flex-1 px-2.5 py-1.5 rounded-[1.5px] border border-emerald-400 bg-emerald-50/40 dark:bg-emerald-950/20 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-ueh-teal"
                                          />
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {distractors.length > 0 && (
                                  <div className="space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-700">
                                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                      {tr(
                                        'Thẻ từ gây nhiễu (xuất hiện trong kho từ nhưng không khớp ô trống nào):',
                                        'Distractor chips (shown in the word bank without matching any blank):'
                                      )}
                                    </div>
                                    {distractors.map((dist) => (
                                      <div key={dist.id} className="flex items-center gap-2">
                                        <input
                                          id={`qe-dnd-dist-${qIdx}-${dist.id}`}
                                          name={`dndDistractor_${qIdx}_${dist.id}`}
                                          aria-label={tr('Từ gây nhiễu kéo thả', 'Drag and drop distractor word')}
                                          type="text"
                                          autoComplete="off"
                                          value={dist.text}
                                          onChange={(e) => upsertChoiceText(dist.id, e.target.value)}
                                          placeholder={tr('Từ gây nhiễu...', 'Distractor word...')}
                                          className="flex-1 px-2.5 py-1.5 rounded-[1.5px] border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs focus:outline-none focus:border-ueh-teal"
                                        />
                                        <button
                                          type="button"
                                          onClick={() =>
                                            updateQuestion(qIdx, {
                                              Drag_Drop_Choices: choices.filter((c) => c.id !== dist.id),
                                            })
                                          }
                                          className="p-1 text-slate-400 hover:text-ueh-danger cursor-pointer"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    ))}
                                  </div>
                                )}

                                <button
                                  type="button"
                                  onClick={() => {
                                    const nextDistId = `d_${Date.now()}_${choices.length + 1}`;
                                    updateQuestion(qIdx, {
                                      Drag_Drop_Choices: [...choices, { id: nextDistId, text: '' }],
                                    });
                                  }}
                                  className="text-xs font-semibold text-slate-600 dark:text-slate-300 hover:text-[#005F69] cursor-pointer"
                                >
                                  {tr('+ Thêm thẻ từ gây nhiễu', '+ Add distractor chip')}
                                </button>
                              </div>
                            );
                          })()}

                          {(q.Question_Type === 'single' || q.Question_Type === 'multiple') && (
                            <div className="space-y-2">
                              {q.Options.map((opt, optIdx) => {
                                const isChecked = q.Correct_Option_Ids.includes(opt.id);
                                return (
                                  <div key={opt.id} className="flex items-center gap-2">
                                    <input
                                      id={`qe-opt-check-${qIdx}-${opt.id}`}
                                      type={q.Question_Type === 'single' ? 'radio' : 'checkbox'}
                                      name={`correct_${q.Question_ID || qIdx}`}
                                      aria-label={tr(`Đánh dấu đáp án ${opt.id.toUpperCase()} đúng`, `Mark option ${opt.id.toUpperCase()} correct`)}
                                      checked={isChecked}
                                      onChange={() => toggleCorrectOption(qIdx, opt.id)}
                                      title={tr('Đánh dấu đáp án đúng', 'Mark as correct answer')}
                                      className="w-4 h-4 accent-[#0075FF] cursor-pointer shrink-0"
                                    />
                                    <span className="font-bold text-xs w-5 text-slate-600 dark:text-slate-300 shrink-0">
                                      {opt.id}.
                                    </span>
                                    <input
                                      id={`qe-opt-text-${qIdx}-${opt.id}`}
                                      name={`optionText_${qIdx}_${opt.id}`}
                                      aria-label={tr(`Nội dung đáp án ${opt.id.toUpperCase()}`, `Option ${opt.id.toUpperCase()} text`)}
                                      type="text"
                                      autoComplete="off"
                                      value={opt.text}
                                      onChange={(e) => {
                                        const nextOpts = q.Options.map((o, i) =>
                                          i === optIdx ? { ...o, text: e.target.value } : o
                                        );
                                        updateQuestion(qIdx, { Options: nextOpts });
                                      }}
                                      placeholder={tr(`Nội dung đáp án ${opt.id.toUpperCase()}...`, `Option ${opt.id.toUpperCase()} text...`)}
                                      className={`flex-1 px-2.5 py-1.5 rounded-[1.5px] border text-xs focus:outline-none focus:border-ueh-teal ${
                                        isChecked
                                          ? 'border-emerald-400 bg-emerald-50/50 dark:bg-emerald-950/30 text-slate-900 dark:text-slate-100'
                                          : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100'
                                      }`}
                                    />
                                    {q.Options.length > 2 && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const nextOpts = q.Options.filter((_, i) => i !== optIdx);
                                          updateQuestion(qIdx, {
                                            Options: nextOpts,
                                            Correct_Option_Ids: q.Correct_Option_Ids.filter(
                                              (id) => id !== opt.id
                                            ),
                                          });
                                        }}
                                        className="p-1 text-slate-400 hover:text-ueh-danger transition-colors cursor-pointer"
                                        title={tr('Xóa phương án', 'Remove option')}
                                      >
                                        <X className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                );
                              })}

                              {q.Options.length < OPTION_KEYS.length && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const used = new Set(q.Options.map((o) => o.id));
                                    const nextKey = OPTION_KEYS.find((k) => !used.has(k)) || `o${q.Options.length + 1}`;
                                    updateQuestion(qIdx, {
                                      Options: [...q.Options, { id: nextKey, text: '' }],
                                    });
                                  }}
                                  className="text-xs font-semibold text-ueh-teal dark:text-teal-400 hover:text-[#d95314] dark:hover:text-orange-400 transition-colors cursor-pointer pl-7"
                                >
                                  {tr('+ Thêm phương án', '+ Add option')}
                                </button>
                              )}
                            </div>
                          )}

                          <input
                            id={`qe-q-expl-${qIdx}`}
                            name={`questionExplanation_${qIdx}`}
                            aria-label={tr(`Giải thích đáp án câu ${qIdx + 1}`, `Question ${qIdx + 1} explanation`)}
                            type="text"
                            autoComplete="off"
                            value={q.Explanation}
                            onChange={(e) => updateQuestion(qIdx, { Explanation: e.target.value })}
                            placeholder={tr(
                              'Giải thích đáp án (hiển thị sau khi nộp bài)...',
                              'Answer explanation (shown after submission)...'
                            )}
                            className="w-full px-3 py-1.5 rounded-[1.5px] border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-300 focus:border-ueh-teal focus:outline-none"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* SECTION 3: TIMING & MOODLE QUIZ SETTINGS */}
        <div className="rounded-[1.5px] border border-[#DFDFDF] dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden">
          <button
            type="button"
            onClick={() => toggleMainSection('settings')}
            aria-expanded={openMainSections.settings}
            className={`w-full px-4 py-3 bg-[#F6F7F8] dark:bg-slate-800/80 ${
              openMainSections.settings ? 'border-b border-[#DFDFDF] dark:border-slate-700' : ''
            } flex items-center justify-between gap-3 text-left text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors cursor-pointer`}
          >
            <span className="flex items-center gap-2 min-w-0">
              {openMainSections.settings ? (
                <ChevronDown className="w-4 h-4 shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 shrink-0" />
              )}
              <span className="text-[14px] font-bold truncate">
                {tr('3. Thời gian mở và Cài đặt thi', '3. Timing and Exam Settings')}
              </span>
            </span>
            <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate max-w-[40%]">
              {title.trim() || tr('Chưa đặt tên đề', 'Untitled exam')}
            </span>
          </button>

          {openMainSections.settings && (
            <div className="p-4 space-y-4">
              {/* General Info */}
              <div className="rounded-[1.5px] border border-[#E5E5E5] dark:border-slate-800 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => toggleSection('general')}
                  className="w-full px-4 py-2.5 bg-[#F8F8F8] dark:bg-slate-800/80 border-b border-[#E5E5E5] dark:border-slate-700 text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors flex items-center gap-2 text-left cursor-pointer"
                >
                  {openSections.general ? (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  )}
                  <Layers className="w-4 h-4 text-ueh-orange shrink-0" />
                  <span className="text-[14px] font-semibold">
                    {tr('Thông tin chung và Học phần', 'General info and Course')}
                  </span>
                </button>
                {openSections.general && (
                  <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className="sm:col-span-2">
                      <label htmlFor="qe-title" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {tr('Tên bài kiểm tra', 'Exam Title')}{' '}
                        <span className="text-ueh-danger dark:text-red-400">*</span>
                      </label>
                      <input
                        id="qe-title"
                        name="quizTitle"
                        type="text"
                        autoComplete="off"
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        placeholder={tr(
                          'VD: Bài kiểm tra 2 — Chương Hiến pháp',
                          'e.g., Exam 2 — Constitutional Law'
                        )}
                        className={inpCls}
                      />
                    </div>
                    <div>
                      <label htmlFor="qe-course" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {tr('Học phần', 'Course')}{' '}
                        <span className="text-ueh-danger dark:text-red-400">*</span>
                      </label>
                      <select
                        id="qe-course"
                        name="quizCourseId"
                        value={courseId}
                        onChange={(e) => {
                          setCourseId(e.target.value);
                          setTargetGradeItemId('');
                        }}
                        className={inpCls}
                      >
                        {courses.length === 0 ? (
                          <option value="">{tr('Chưa có học phần', 'No courses available')}</option>
                        ) : (
                          courses.map((c) => (
                            <option key={c.Course_ID} value={c.Course_ID}>
                              {formatCourseDisplayName(c)}
                              {c.Exam_Format ? ` (${localizeExamFormat(c.Exam_Format, lang)})` : ''}
                            </option>
                          ))
                        )}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="qe-section" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {tr('Thư mục / Phần trong khóa học', 'Topic / Section in course')}
                      </label>
                      <input
                        id="qe-section"
                        name="quizSectionName"
                        type="text"
                        autoComplete="off"
                        value={sectionName}
                        onChange={(e) => setSectionName(e.target.value)}
                        placeholder={tr(
                          'VD: Chung, Chương 1, Thi giữa kỳ',
                          'e.g., General, Chapter 1, Midterm'
                        )}
                        className={inpCls}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="qe-description" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        {tr('Mô tả và Hướng dẫn làm bài', 'Description and Instructions')}
                      </label>
                      <textarea
                        id="qe-description"
                        name="quizDescription"
                        rows={2}
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder={tr(
                          'VD: Đề thi giữa kỳ gồm 25 câu hỏi, không sử dụng tài liệu...',
                          'e.g., Midterm exam with 25 questions, closed-book...'
                        )}
                        className={inpCls}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 1. MOODLE SECTION: Đang tính giờ */}
              <div className="rounded-[1.5px] border border-[#E5E5E5] dark:border-slate-800 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => toggleSection('timing')}
                  className="w-full px-4 py-2.5 bg-[#F8F8F8] dark:bg-slate-800/80 border-b border-[#E5E5E5] dark:border-slate-700 text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors flex items-center gap-2 text-left cursor-pointer"
                >
                  {openSections.timing ? (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  )}
                  <span className="text-[15px] font-normal">
                    {tr('Đang tính giờ', 'Timing')}
                  </span>
                </button>

                {openSections.timing && (
                  <div className="px-4 py-2 divide-y divide-[#F0F0F0] dark:divide-slate-800 text-[13px]">
                    {/* Bắt đầu được phép truy cập */}
                    {(() => {
                      const openParts = parseDateTimeParts(openAt);
                      const years = Array.from({ length: 8 }, (_, idx) => new Date().getFullYear() - 2 + idx);
                      const selectCls = `px-2 py-1.5 rounded-[1.5px] border text-[12.5px] focus:outline-none focus:border-[#005F69] ${
                        openEnabled
                          ? 'border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#333333] dark:text-slate-100 cursor-pointer'
                          : 'border-[#DCDCDC] dark:border-slate-800 bg-[#F3F3F3] dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                      }`;
                      return (
                        <div className="py-3 grid grid-cols-1 md:grid-cols-[235px_1fr] items-center gap-2">
                          <div className="flex items-center gap-1.5 text-[#333333] dark:text-slate-200">
                            <span>{tr('Bắt đầu được phép truy cập', 'Open the quiz')}</span>
                            <span
                              title={tr(
                                "Sinh viên chỉ có thể bắt đầu làm bài từ thời điểm này. Bỏ chọn 'Mở' nếu muốn mở ngay lập tức.",
                                "Students can only start attempting after this time. Uncheck 'Enable' to open immediately."
                              )}
                              className="text-slate-400 hover:text-[#005F69] cursor-help"
                            >
                              <HelpCircle className="w-3.5 h-3.5" />
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              id="qe-open-day"
                              name="openDay"
                              aria-label={tr('Ngày mở bài thi', 'Open day')}
                              disabled={!openEnabled}
                              value={openParts.day}
                              onChange={(e) =>
                                setOpenAt(buildDateTimeLocal({ ...openParts, day: Number(e.target.value) }))
                              }
                              className={selectCls}
                            >
                              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                            <select
                              id="qe-open-month"
                              name="openMonth"
                              aria-label={tr('Tháng mở bài thi', 'Open month')}
                              disabled={!openEnabled}
                              value={openParts.month}
                              onChange={(e) =>
                                setOpenAt(buildDateTimeLocal({ ...openParts, month: Number(e.target.value) }))
                              }
                              className={selectCls}
                            >
                              {monthLabels.map((mLabel, mIdx) => (
                                <option key={mIdx + 1} value={mIdx + 1}>
                                  {mLabel}
                                </option>
                              ))}
                            </select>
                            <select
                              id="qe-open-year"
                              name="openYear"
                              aria-label={tr('Năm mở bài thi', 'Open year')}
                              disabled={!openEnabled}
                              value={openParts.year}
                              onChange={(e) =>
                                setOpenAt(buildDateTimeLocal({ ...openParts, year: Number(e.target.value) }))
                              }
                              className={selectCls}
                            >
                              {years.map((y) => (
                                <option key={y} value={y}>
                                  {y}
                                </option>
                              ))}
                            </select>
                            <select
                              id="qe-open-hour"
                              name="openHour"
                              aria-label={tr('Giờ mở bài thi', 'Open hour')}
                              disabled={!openEnabled}
                              value={openParts.hour}
                              onChange={(e) =>
                                setOpenAt(buildDateTimeLocal({ ...openParts, hour: Number(e.target.value) }))
                              }
                              className={selectCls}
                            >
                              {Array.from({ length: 24 }, (_, h) => (
                                <option key={h} value={h}>
                                  {pad2(h)}
                                </option>
                              ))}
                            </select>
                            <select
                              id="qe-open-minute"
                              name="openMinute"
                              aria-label={tr('Phút mở bài thi', 'Open minute')}
                              disabled={!openEnabled}
                              value={openParts.minute}
                              onChange={(e) =>
                                setOpenAt(buildDateTimeLocal({ ...openParts, minute: Number(e.target.value) }))
                              }
                              className={selectCls}
                            >
                              {Array.from({ length: 60 }, (_, m) => (
                                <option key={m} value={m}>
                                  {pad2(m)}
                                </option>
                              ))}
                            </select>
                            <MoodleCalendarButton
                              disabled={!openEnabled}
                              parts={openParts}
                              onSelectDate={({ year, month, day }) =>
                                setOpenAt(buildDateTimeLocal({ ...openParts, year, month, day }))
                              }
                            />
                            <label htmlFor="qe-open-enabled" className="inline-flex items-center gap-1.5 ml-1.5 text-[12.5px] text-[#333333] dark:text-slate-200 cursor-pointer select-none">
                              <input
                                id="qe-open-enabled"
                                name="openEnabled"
                                type="checkbox"
                                checked={openEnabled}
                                onChange={(e) => setOpenEnabled(e.target.checked)}
                                className="accent-[#0075FF] cursor-pointer"
                              />
                              <span>{tr('Mở', 'Enable')}</span>
                            </label>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Đóng bài kiểm tra lại */}
                    {(() => {
                      const closeParts = parseDateTimeParts(closeAt);
                      const years = Array.from({ length: 8 }, (_, idx) => new Date().getFullYear() - 2 + idx);
                      const selectCls = `px-2 py-1.5 rounded-[1.5px] border text-[12.5px] focus:outline-none focus:border-[#005F69] ${
                        closeEnabled
                          ? 'border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#333333] dark:text-slate-100 cursor-pointer'
                          : 'border-[#DCDCDC] dark:border-slate-800 bg-[#F3F3F3] dark:bg-slate-800/60 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                      }`;
                      return (
                        <div className="py-3 grid grid-cols-1 md:grid-cols-[235px_1fr] items-center gap-2">
                          <div className="flex items-center gap-1.5 text-[#333333] dark:text-slate-200">
                            <span>{tr('Đóng bài kiểm tra lại', 'Close the exam')}</span>
                            <span
                              title={tr(
                                "Hạn cuối sinh viên phải hoàn tất và nộp bài. Bỏ chọn 'Mở' nếu không giới hạn ngày đóng.",
                                "Deadline for completing and submitting the quiz. Uncheck 'Enable' for no closing date."
                              )}
                              className="text-slate-400 hover:text-[#005F69] cursor-help"
                            >
                              <HelpCircle className="w-3.5 h-3.5" />
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <select
                              id="qe-close-day"
                              name="closeDay"
                              aria-label={tr('Ngày đóng bài thi', 'Close day')}
                              disabled={!closeEnabled}
                              value={closeParts.day}
                              onChange={(e) =>
                                setCloseAt(buildDateTimeLocal({ ...closeParts, day: Number(e.target.value) }))
                              }
                              className={selectCls}
                            >
                              {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                                <option key={d} value={d}>
                                  {d}
                                </option>
                              ))}
                            </select>
                            <select
                              id="qe-close-month"
                              name="closeMonth"
                              aria-label={tr('Tháng đóng bài thi', 'Close month')}
                              disabled={!closeEnabled}
                              value={closeParts.month}
                              onChange={(e) =>
                                setCloseAt(buildDateTimeLocal({ ...closeParts, month: Number(e.target.value) }))
                              }
                              className={selectCls}
                            >
                              {monthLabels.map((mLabel, mIdx) => (
                                <option key={mIdx + 1} value={mIdx + 1}>
                                  {mLabel}
                                </option>
                              ))}
                            </select>
                            <select
                              id="qe-close-year"
                              name="closeYear"
                              aria-label={tr('Năm đóng bài thi', 'Close year')}
                              disabled={!closeEnabled}
                              value={closeParts.year}
                              onChange={(e) =>
                                setCloseAt(buildDateTimeLocal({ ...closeParts, year: Number(e.target.value) }))
                              }
                              className={selectCls}
                            >
                              {years.map((y) => (
                                <option key={y} value={y}>
                                  {y}
                                </option>
                              ))}
                            </select>
                            <select
                              id="qe-close-hour"
                              name="closeHour"
                              aria-label={tr('Giờ đóng bài thi', 'Close hour')}
                              disabled={!closeEnabled}
                              value={closeParts.hour}
                              onChange={(e) =>
                                setCloseAt(buildDateTimeLocal({ ...closeParts, hour: Number(e.target.value) }))
                              }
                              className={selectCls}
                            >
                              {Array.from({ length: 24 }, (_, h) => (
                                <option key={h} value={h}>
                                  {pad2(h)}
                                </option>
                              ))}
                            </select>
                            <select
                              id="qe-close-minute"
                              name="closeMinute"
                              aria-label={tr('Phút đóng bài thi', 'Close minute')}
                              disabled={!closeEnabled}
                              value={closeParts.minute}
                              onChange={(e) =>
                                setCloseAt(buildDateTimeLocal({ ...closeParts, minute: Number(e.target.value) }))
                              }
                              className={selectCls}
                            >
                              {Array.from({ length: 60 }, (_, m) => (
                                <option key={m} value={m}>
                                  {pad2(m)}
                                </option>
                              ))}
                            </select>
                            <MoodleCalendarButton
                              disabled={!closeEnabled}
                              parts={closeParts}
                              onSelectDate={({ year, month, day }) =>
                                setCloseAt(buildDateTimeLocal({ ...closeParts, year, month, day }))
                              }
                            />
                            <label htmlFor="qe-close-enabled" className="inline-flex items-center gap-1.5 ml-1.5 text-[12.5px] text-[#333333] dark:text-slate-200 cursor-pointer select-none">
                              <input
                                id="qe-close-enabled"
                                name="closeEnabled"
                                type="checkbox"
                                checked={closeEnabled}
                                onChange={(e) => setCloseEnabled(e.target.checked)}
                                className="accent-[#0075FF] cursor-pointer"
                              />
                              <span>{tr('Mở', 'Enable')}</span>
                            </label>
                          </div>
                        </div>
                      );
                    })()}

                    {/* Giới hạn thời gian */}
                    <div className="py-3 grid grid-cols-1 md:grid-cols-[235px_1fr] items-center gap-2">
                      <div className="flex items-center gap-1.5 text-[#333333] dark:text-slate-200">
                        <span>{tr('Giới hạn thời gian', 'Time limit')}</span>
                        <span
                          title={tr(
                            'Nếu bật, đồng hồ đếm ngược sẽ chạy khi thí sinh bấm Bắt đầu làm bài.',
                            'If enabled, a countdown timer starts when the examinee begins the attempt.'
                          )}
                          className="text-slate-400 hover:text-[#005F69] cursor-help"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          id="qe-time-limit-amount"
                          name="timeLimitAmount"
                          aria-label={tr('Giá trị giới hạn thời gian', 'Time limit value')}
                          type="number"
                          min={1}
                          max={999}
                          disabled={!timeLimitEnabled}
                          value={timeLimitAmount}
                          onChange={(e) =>
                            setTimeLimitAmount(Math.max(1, Number(e.target.value) || 1))
                          }
                          className={`w-16 px-2.5 py-1.5 rounded-[1.5px] border text-[13px] tabular-nums focus:outline-none focus:border-[#005F69] ${
                            timeLimitEnabled
                              ? 'border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#333333] dark:text-slate-100'
                              : 'border-[#DCDCDC] dark:border-slate-800 bg-[#F3F3F3] dark:bg-slate-800/60 text-slate-400 cursor-not-allowed'
                          }`}
                        />
                        <select
                          id="qe-time-limit-unit"
                          name="timeLimitUnit"
                          aria-label={tr('Đơn vị giới hạn thời gian', 'Time limit unit')}
                          disabled={!timeLimitEnabled}
                          value={timeLimitUnit}
                          onChange={(e) => setTimeLimitUnit(e.target.value as TimingUnit)}
                          className={`px-2.5 py-1.5 rounded-[1.5px] border text-[13px] focus:outline-none focus:border-[#005F69] ${
                            timeLimitEnabled
                              ? 'border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#333333] dark:text-slate-100 cursor-pointer'
                              : 'border-[#DCDCDC] dark:border-slate-800 bg-[#F3F3F3] dark:bg-slate-800/60 text-slate-400 cursor-not-allowed'
                          }`}
                        >
                          <option value="minutes">{tr('phút', 'minutes')}</option>
                          <option value="hours">{tr('giờ', 'hours')}</option>
                          <option value="seconds">{tr('giây', 'seconds')}</option>
                        </select>
                        <label htmlFor="qe-time-limit-enabled" className="inline-flex items-center gap-1.5 text-[12.5px] text-[#333333] dark:text-slate-200 cursor-pointer select-none">
                          <input
                            id="qe-time-limit-enabled"
                            name="timeLimitEnabled"
                            type="checkbox"
                            checked={timeLimitEnabled}
                            onChange={(e) => setTimeLimitEnabled(e.target.checked)}
                            className="accent-[#0075FF] cursor-pointer"
                          />
                          <span>{tr('Mở', 'Enable')}</span>
                        </label>
                      </div>
                    </div>

                    {/* Khi hết hạn */}
                    <div className="py-3 grid grid-cols-1 md:grid-cols-[235px_1fr] items-center gap-2">
                      <div className="flex items-center gap-1.5 text-[#333333] dark:text-slate-200">
                        <span>{tr('Khi hết hạn', 'When time expires')}</span>
                        <span
                          title={tr(
                            'Quy định cách xử lý nếu đồng hồ hết giờ mà thí sinh chưa nhấn nộp bài.',
                            'Defines how an open attempt is handled when the timer reaches zero.'
                          )}
                          className="text-slate-400 hover:text-[#005F69] cursor-help"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <div>
                        <select
                          id="qe-auto-submit"
                          name="autoSubmitOnExpire"
                          aria-label={tr('Xử lý khi hết hạn thời gian', 'When time expires')}
                          value={autoSubmitOnExpire ? 'auto' : 'manual'}
                          onChange={(e) => setAutoSubmitOnExpire(e.target.value === 'auto')}
                          className="w-full max-w-lg px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#333333] dark:text-slate-100 text-[13px] focus:outline-none focus:border-[#005F69] cursor-pointer"
                        >
                          <option value="auto">
                            {tr(
                              'Bài làm mở sẽ được tự động nộp',
                              'Open attempts are submitted automatically'
                            )}
                          </option>
                          <option value="manual">
                            {tr(
                              'Bài làm phải được nộp trước khi hết hạn, nếu không sẽ không tự động nộp',
                              'Attempts must be submitted before time expires, or they are not auto-submitted'
                            )}
                          </option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 2. MOODLE SECTION: Điểm */}
              <div className="rounded-[1.5px] border border-[#E5E5E5] dark:border-slate-800 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => toggleSection('grade')}
                  className="w-full px-4 py-2.5 bg-[#F8F8F8] dark:bg-slate-800/80 border-b border-[#E5E5E5] dark:border-slate-700 text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors flex items-center gap-2 text-left cursor-pointer"
                >
                  {openSections.grade ? (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  )}
                  <span className="text-[15px] font-normal">
                    {tr('Điểm', 'Grade')}
                  </span>
                </button>

                {openSections.grade && (
                  <div className="px-4 py-2 divide-y divide-[#F0F0F0] dark:divide-slate-800 text-[13px]">
                    {/* Chuyên mục điểm */}
                    <div className="py-3 grid grid-cols-1 md:grid-cols-[235px_1fr] items-center gap-2">
                      <div className="flex items-center gap-1.5 text-[#333333] dark:text-slate-200">
                        <span>{tr('Chuyên mục điểm', 'Grade category')}</span>
                        <span
                          title={tr(
                            'Chọn cột điểm của học phần nếu muốn đồng bộ kết quả bài thi này vào bảng điểm.',
                            'Choose a course grade item to sync quiz scores directly into the gradebook.'
                          )}
                          className="text-slate-400 hover:text-[#005F69] cursor-help"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <div>
                        <select
                          id="qe-grade-category"
                          name="targetGradeItemId"
                          aria-label={tr('Chuyên mục điểm', 'Grade category')}
                          value={targetGradeItemId}
                          onChange={(e) => setTargetGradeItemId(e.target.value)}
                          className="px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#333333] dark:text-slate-100 text-[13px] focus:outline-none focus:border-[#005F69] cursor-pointer"
                        >
                          <option value="">{tr('Chưa được phân chuyên mục', 'Uncategorised')}</option>
                          <option value="__FINAL__">{tr('Thi Cuối kỳ', 'Final Exam')}</option>
                          {courseGradeItems.map((it) => (
                            <option key={it.Item_ID} value={it.Item_ID}>
                              {it.Item_Name} ({localizeGradeCategory(it.Category, lang)})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Điểm để qua */}
                    <div className="py-3 grid grid-cols-1 md:grid-cols-[235px_1fr] items-center gap-2">
                      <div className="flex items-center gap-1.5 text-[#333333] dark:text-slate-200">
                        <span>{tr('Điểm để qua', 'Grade to pass')}</span>
                        <span
                          title={tr(
                            'Điểm tối thiểu trên thang 10 để đạt yêu cầu bài thi (mặc định 5,0 nếu để trống).',
                            'Minimum score out of 10 required to pass (defaults to 5.0 if left blank).'
                          )}
                          className="text-slate-400 hover:text-[#005F69] cursor-help"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <div>
                        <input
                          id="qe-pass-score"
                          name="passScoreInput"
                          aria-label={tr('Điểm để qua', 'Grade to pass')}
                          type="number"
                          min={0}
                          max={10}
                          step={0.5}
                          value={passScoreInput}
                          onChange={(e) => setPassScoreInput(e.target.value)}
                          placeholder=""
                          className="w-full max-w-[340px] px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#333333] dark:text-slate-100 text-[13px] tabular-nums focus:outline-none focus:border-[#005F69]"
                        />
                      </div>
                    </div>

                    {/* Số lượt làm bài cho phép */}
                    <div className="py-3 grid grid-cols-1 md:grid-cols-[235px_1fr] items-center gap-2">
                      <div className="flex items-center gap-1.5 text-[#333333] dark:text-slate-200">
                        <span>{tr('Số lượt làm bài cho phép', 'Attempts allowed')}</span>
                        <span
                          title={tr(
                            'Giới hạn số lần thí sinh được làm bài kiểm tra này.',
                            'Maximum number of attempts allowed for this exam.'
                          )}
                          className="text-slate-400 hover:text-[#005F69] cursor-help"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <div>
                        <select
                          id="qe-max-attempts"
                          name="maxAttempts"
                          aria-label={tr('Số lượt làm bài cho phép', 'Attempts allowed')}
                          value={maxAttempts}
                          onChange={(e) => setMaxAttempts(Number(e.target.value) || 0)}
                          className="px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#333333] dark:text-slate-100 text-[13px] focus:outline-none focus:border-[#005F69] cursor-pointer"
                        >
                          <option value={0}>{tr('Không giới hạn', 'Unlimited')}</option>
                          {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                          {maxAttempts > 10 && <option value={maxAttempts}>{maxAttempts}</option>}
                        </select>
                      </div>
                    </div>

                    {/* Cách tính điểm */}
                    <div className="py-3 grid grid-cols-1 md:grid-cols-[235px_1fr] items-center gap-2">
                      <div className="flex items-center gap-1.5 text-[#333333] dark:text-slate-200">
                        <span>{tr('Cách tính điểm', 'Grading method')}</span>
                        <span
                          title={tr(
                            'Khi cho phép làm nhiều lần, điểm chính thức sẽ được tính theo phương thức này.',
                            'When multiple attempts are allowed, the final grade is calculated using this method.'
                          )}
                          className="text-slate-400 hover:text-[#005F69] cursor-help"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <div>
                        <select
                          id="qe-grade-method"
                          name="gradeMethod"
                          aria-label={tr('Cách tính điểm', 'Grading method')}
                          value={gradeMethod}
                          onChange={(e) => setGradeMethod(e.target.value as QuizGradeMethod)}
                          className="px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#333333] dark:text-slate-100 text-[13px] focus:outline-none focus:border-[#005F69] cursor-pointer"
                        >
                          <option value="highest">{tr('Lần cao nhất', 'Highest grade')}</option>
                          <option value="average">{tr('Điểm trung bình', 'Average grade')}</option>
                          <option value="first">{tr('Lượt làm bài đầu', 'First attempt')}</option>
                          <option value="last">{tr('Lượt làm bài cuối', 'Last attempt')}</option>
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 3. MOODLE SECTION: Bố cục */}
              <div className="rounded-[1.5px] border border-[#E5E5E5] dark:border-slate-800 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => toggleSection('layout')}
                  className="w-full px-4 py-2.5 bg-[#F8F8F8] dark:bg-slate-800/80 border-b border-[#E5E5E5] dark:border-slate-700 text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors flex items-center gap-2 text-left cursor-pointer"
                >
                  {openSections.layout ? (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  )}
                  <span className="text-[15px] font-normal">
                    {tr('Bố cục', 'Layout')}
                  </span>
                </button>

                {openSections.layout && (
                  <div className="px-4 py-2 divide-y divide-[#F0F0F0] dark:divide-slate-800 text-[13px]">
                    {/* Trang mới */}
                    <div className="py-3 grid grid-cols-1 md:grid-cols-[235px_1fr] items-center gap-2">
                      <div className="flex items-center gap-1.5 text-[#333333] dark:text-slate-200">
                        <span>{tr('Trang mới', 'New page')}</span>
                        <span
                          title={tr(
                            'Số lượng câu hỏi hiển thị trên mỗi trang khi thí sinh làm bài.',
                            'Number of questions displayed per page during an attempt.'
                          )}
                          className="text-slate-400 hover:text-[#005F69] cursor-help"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <div>
                        <select
                          id="qe-questions-per-page"
                          name="questionsPerPage"
                          aria-label={tr('Số câu hỏi mỗi trang', 'Questions per page')}
                          value={questionsPerPage}
                          onChange={(e) => setQuestionsPerPage(Number(e.target.value) || 0)}
                          className="w-full max-w-[400px] px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#333333] dark:text-slate-100 text-[13px] focus:outline-none focus:border-[#005F69] cursor-pointer"
                        >
                          <option value={0}>
                            {tr(
                              'Không bao giờ, tất cả các câu hỏi trên cùng một trang',
                              'Never, all questions on one page'
                            )}
                          </option>
                          <option value={1}>
                            {tr('Mỗi trang 1 câu hỏi', '1 question per page')}
                          </option>
                          {Array.from({ length: 19 }, (_, idx) => idx + 2).map((n) => (
                            <option key={n} value={n}>
                              {tr(`Mỗi trang ${n} câu hỏi`, `Every ${n} questions`)}
                            </option>
                          ))}
                          {questionsPerPage > 20 && (
                            <option value={questionsPerPage}>
                              {tr(`Mỗi trang ${questionsPerPage} câu hỏi`, `Every ${questionsPerPage} questions`)}
                            </option>
                          )}
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* 4. MOODLE SECTION: Question behaviour & Chế độ thi */}
              <div className="rounded-[1.5px] border border-[#E5E5E5] dark:border-slate-800 bg-white dark:bg-slate-900">
                <button
                  type="button"
                  onClick={() => toggleSection('behaviour')}
                  className="w-full px-4 py-2.5 bg-[#F8F8F8] dark:bg-slate-800/80 border-b border-[#E5E5E5] dark:border-slate-700 text-[#333333] dark:text-slate-100 hover:text-[#005F69] dark:hover:text-teal-300 transition-colors flex items-center gap-2 text-left cursor-pointer"
                >
                  {openSections.behaviour ? (
                    <ChevronDown className="w-4 h-4 shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 shrink-0" />
                  )}
                  <span className="text-[15px] font-normal">
                    {tr('Hành vi câu hỏi và Chế độ thi', 'Question behaviour and Exam mode')}
                  </span>
                </button>

                {openSections.behaviour && (
                  <div className="px-4 py-3 space-y-4 text-[13px]">
                    {/* Chế độ làm bài */}
                    <div className="grid grid-cols-1 md:grid-cols-[235px_1fr] items-start gap-2">
                      <div className="flex items-center gap-1.5 text-[#333333] dark:text-slate-200 pt-1.5">
                        <span>{tr('Chế độ làm bài', 'Attempt mode')}</span>
                        <span
                          title={tr(
                            'Chọn làm bài luyện tập trên web hoặc khóa toàn màn hình như phòng thi thật.',
                            'Choose regular web practice mode or locked fullscreen exam mode.'
                          )}
                          className="text-slate-400 hover:text-[#005F69] cursor-help"
                        >
                          <HelpCircle className="w-3.5 h-3.5" />
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        <select
                          id="qe-exam-mode"
                          name="examMode"
                          aria-label={tr('Chế độ làm bài', 'Attempt mode')}
                          value={examMode}
                          onChange={(e) => {
                            const nextMode = e.target.value as QuizExamMode;
                            setExamMode(nextMode);
                            if (nextMode === 'exam') {
                              setAutoSubmitOnExpire(true);
                            }
                          }}
                          className="w-full max-w-lg px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#333333] dark:text-slate-100 text-[13px] focus:outline-none focus:border-[#005F69] cursor-pointer"
                        >
                          <option value="practice">
                            {tr(
                              'Luyện tập — Làm bài thông thường, xem lại đáp án ngay sau khi nộp',
                              'Practice — Normal attempt, review answers immediately after submission'
                            )}
                          </option>
                          <option value="exam">
                            {tr(
                              'Thi toàn màn hình — khóa điều hướng, tự thoát sau 30s khi hết giờ',
                              'Fullscreen Exam — locked navigation, auto-exit 30s after timeout'
                            )}
                          </option>
                        </select>
                        {examMode === 'exam' && !timeLimitEnabled && (
                          <div className="text-[11px] font-semibold text-[#D9530F] dark:text-orange-400">
                            {tr(
                              'Lưu ý: Bạn đang tắt Giới hạn thời gian. Nên bật mục Mở ở Giới hạn thời gian phía trên để đồng hồ đếm ngược hoạt động như thi thật.',
                              'Note: Time limit is currently disabled. Enable the Time limit option above so the countdown timer works like a real exam.'
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Số câu rút ngẫu nhiên */}
                    <div className="grid grid-cols-1 md:grid-cols-[235px_1fr] items-center gap-2 pt-2 border-t border-[#F0F0F0] dark:border-slate-800">
                      <label htmlFor="qe-random-count" className="text-[#333333] dark:text-slate-200">
                        {tr('Số câu rút ngẫu nhiên mỗi lần thi', 'Random questions drawn per attempt')}
                      </label>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          id="qe-random-count"
                          name="randomCount"
                          type="number"
                          min={0}
                          max={questions.length || 500}
                          value={randomCount}
                          onChange={(e) => setRandomCount(Math.max(0, Number(e.target.value) || 0))}
                          className="w-24 px-2.5 py-1.5 rounded-[1.5px] border border-[#CCCCCC] dark:border-slate-700 bg-white dark:bg-slate-950 text-[#333333] dark:text-slate-100 text-[13px] tabular-nums focus:outline-none focus:border-[#005F69]"
                        />
                        <span className="text-xs text-slate-500 dark:text-slate-400">
                          {tr(
                            `0 = Lấy đủ toàn bộ ${questions.length} câu trong đề`,
                            `0 = Include all ${questions.length} questions`
                          )}
                        </span>
                      </div>
                    </div>

                    {/* Checkboxes xáo trộn & xem lại */}
                    <div className="grid grid-cols-1 md:grid-cols-[235px_1fr] items-start gap-2 pt-2 border-t border-[#F0F0F0] dark:border-slate-800">
                      <div className="text-[#333333] dark:text-slate-200">
                        {tr('Xáo trộn và Xem lại', 'Shuffle and Review')}
                      </div>
                      <div className="flex flex-col gap-2 text-[12.5px] text-slate-700 dark:text-slate-300">
                        <label htmlFor="qe-shuffle-questions" className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            id="qe-shuffle-questions"
                            name="shuffleQuestions"
                            type="checkbox"
                            checked={shuffleQuestions}
                            onChange={(e) => setShuffleQuestions(e.target.checked)}
                            className="accent-[#0075FF] cursor-pointer"
                          />
                          <span>{tr('Xáo trộn thứ tự câu hỏi', 'Shuffle question order')}</span>
                        </label>
                        <label htmlFor="qe-shuffle-options" className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            id="qe-shuffle-options"
                            name="shuffleOptions"
                            type="checkbox"
                            checked={shuffleOptions}
                            onChange={(e) => setShuffleOptions(e.target.checked)}
                            className="accent-[#0075FF] cursor-pointer"
                          />
                          <span>
                            {tr(
                              'Xáo trộn trong câu hỏi (phương án / từ kéo thả)',
                              'Shuffle within questions (choices / drag tokens)'
                            )}
                          </span>
                        </label>
                        <label htmlFor="qe-allow-review" className="inline-flex items-center gap-2 cursor-pointer">
                          <input
                            id="qe-allow-review"
                            name="allowReview"
                            type="checkbox"
                            checked={allowReview}
                            onChange={(e) => setAllowReview(e.target.checked)}
                            className="accent-[#0075FF] cursor-pointer"
                          />
                          <span>
                            {tr(
                              'Cho phép xem lại đáp án đúng và giải thích sau khi nộp bài',
                              'Allow reviewing correct answers and explanations after submission'
                            )}
                          </span>
                        </label>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Page Footer */}
      <div className="px-5 py-3.5 bg-slate-50 dark:bg-slate-800/70 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-500 dark:text-slate-400">
          {questions.length > 0
            ? tr(
                `Sẵn sàng lưu đề thi với ${questions.length} câu hỏi.`,
                `Ready to save quiz with ${questions.length} questions.`
              )
            : tr(
                'Hãy thêm ít nhất 1 câu hỏi để hoàn tất tạo đề.',
                'Add at least 1 question to complete this quiz.'
              )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-[1.5px] border border-slate-300 dark:border-slate-700 hover:border-[#005F69] hover:text-[#005F69] dark:hover:text-teal-300 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors cursor-pointer"
          >
            {tr('Quay lại', 'Go back')}
          </button>
          <button
            type="submit"
            className="px-5 py-2 rounded-[1.5px] bg-ueh-orange hover:bg-[#d95314] text-white text-xs font-bold transition-colors cursor-pointer"
          >
            {initialQuiz
              ? tr('Lưu thay đổi đề thi', 'Save quiz changes')
              : tr('Tạo bài thi', 'Create Exam')}
          </button>
        </div>
      </div>

      {/* Moodle-style Question Type Picker Modal */}
      {questionTypePickerOpen && (
        <div
          className="fixed inset-0 z-[80] bg-black/50 flex items-center justify-center p-4"
          onClick={() => setQuestionTypePickerOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 border border-[#CCCCCC] dark:border-slate-700 rounded-[1.5px] max-w-2xl w-full overflow-hidden shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 bg-[#F5F5F5] dark:bg-slate-800 border-b border-[#E5E5E5] dark:border-slate-700 flex items-center justify-between">
              <h3 className="text-[14px] font-bold text-[#333333] dark:text-white">
                {tr('Chọn một dạng câu hỏi để thêm', 'Choose a question type to add')}
              </h3>
              <button
                type="button"
                onClick={() => setQuestionTypePickerOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
                aria-label={tr('Đóng', 'Close')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[260px_1fr] divide-y sm:divide-y-0 sm:divide-x divide-[#EAEAEA] dark:divide-slate-800">
              <div className="py-2 bg-[#FAFAFA] dark:bg-slate-950/60 divide-y divide-[#F0F0F0] dark:divide-slate-800">
                {moodleQuestionTypes.map((item) => {
                  const selected = pickedNewQuestionType === item.type;
                  const renderIcon = () => {
                    if (item.type === 'true_false') {
                      return (
                        <span className="inline-flex items-center gap-0.5 w-4 justify-center text-slate-800 dark:text-slate-200">
                          <span className="w-1.5 h-1.5 rounded-full bg-current" />
                          <span className="w-1.5 h-1.5 rounded-full bg-current" />
                        </span>
                      );
                    }
                    if (item.type === 'matching') return <ArrowLeftRight className="w-4 h-4 text-slate-700 dark:text-slate-300" />;
                    if (item.type === 'short_answer') return <Type className="w-4 h-4 text-slate-700 dark:text-slate-300" />;
                    if (item.type === 'drag_drop_text') return <Move className="w-4 h-4 text-slate-700 dark:text-slate-300" />;
                    if (item.type === 'multiple') return <CheckSquare className="w-4 h-4 text-slate-700 dark:text-slate-300" />;
                    return <ListChecks className="w-4 h-4 text-slate-700 dark:text-slate-300" />;
                  };
                  return (
                    <label
                      key={item.type}
                      htmlFor={`qe-moodle-qtype-${item.type}`}
                      className={`flex items-center gap-2.5 px-3.5 py-2 text-[12.5px] cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#EDF6F5] dark:bg-teal-950/40 font-semibold text-[#005F69] dark:text-teal-300'
                          : 'text-[#444444] dark:text-slate-300 hover:text-[#005F69] dark:hover:text-teal-300'
                      }`}
                    >
                      <input
                        id={`qe-moodle-qtype-${item.type}`}
                        type="radio"
                        name="moodleQuestionType"
                        checked={selected}
                        onChange={() => setPickedNewQuestionType(item.type)}
                        className="accent-[#0075FF] cursor-pointer shrink-0"
                      />
                      <span className="shrink-0">{renderIcon()}</span>
                      <span className="truncate">{item.label}</span>
                    </label>
                  );
                })}
              </div>

              <div className="p-4 flex flex-col justify-between gap-4 text-[12.5px] text-[#555555] dark:text-slate-300">
                <div className="space-y-2">
                  <div className="font-bold text-[#333333] dark:text-white text-sm">
                    {moodleQuestionTypes.find((m) => m.type === pickedNewQuestionType)?.label}
                  </div>
                  <p className="leading-relaxed">
                    {moodleQuestionTypes.find((m) => m.type === pickedNewQuestionType)?.description}
                  </p>
                </div>
                <div className="text-[11px] text-slate-400">
                  {tr(
                    'Sau khi thêm, bạn có thể chỉnh sửa nội dung, ảnh minh họa, công thức LaTeX và thang điểm từng câu.',
                    'After adding, you can edit the prompt, images, LaTeX formulas, and points for each question.'
                  )}
                </div>
              </div>
            </div>

            <div className="px-4 py-3 bg-[#F5F5F5] dark:bg-slate-800 border-t border-[#E5E5E5] dark:border-slate-700 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleAddQuestionByType(pickedNewQuestionType)}
                className="px-4 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                {tr('Thêm câu hỏi', 'Add')}
              </button>
              <button
                type="button"
                onClick={() => setQuestionTypePickerOpen(false)}
                className="px-4 py-1.5 rounded-[1.5px] bg-[#C9302C] hover:bg-[#AC2925] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                {tr('Huỷ bỏ', 'Cancel')}
              </button>
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
