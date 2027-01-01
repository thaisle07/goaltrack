import { PortalData, ScaleTier } from '../types/academic';
import { createEmptyPortalData, DEFAULT_UEH_SCALE, EMPTY_STUDENT_PROFILE } from './uehGrading';

interface GasLoadResult {
  hasData: boolean;
  data?: Partial<PortalData>;
}

interface GasSaveResult {
  ok: boolean;
  savedAt?: string;
}

interface GasScriptRunner {
  withSuccessHandler: (cb: (res: unknown) => void) => GasScriptRunner;
  withFailureHandler: (cb: (err: unknown) => void) => GasScriptRunner;
  loadPortalData: () => void;
  savePortalData: (payload: PortalData) => void;
}

function getGasRunner(): GasScriptRunner | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    google?: { script?: { run?: GasScriptRunner } };
  };
  return w.google?.script?.run ?? null;
}

export function isGasEnvironment(): boolean {
  return getGasRunner() !== null;
}

export function normalizePortalData(raw?: Partial<PortalData> | null): PortalData {
  const empty = createEmptyPortalData();
  if (!raw) return empty;

  const scaleTable: ScaleTier[] =
    Array.isArray(raw.scaleTable) && raw.scaleTable.length > 0
      ? raw.scaleTable.map((r) => ({
          min10: Number(r.min10) || 0,
          max10: Number(r.max10) || 0,
          letter: String(r.letter || ''),
          gpa4: Number(r.gpa4) || 0,
          label: String(r.label || ''),
          passed: Boolean(r.passed),
        }))
      : DEFAULT_UEH_SCALE.map((t) => ({ ...t }));

  return {
    ...empty,
    ...raw,
    onboardingCompleted: Boolean(raw.onboardingCompleted),
    profile: {
      ...EMPTY_STUDENT_PROFILE,
      ...(raw.profile || {}),
    },
    settings: {
      ...empty.settings,
      ...(raw.settings || {}),
      Rounding_Rule:
        raw.settings?.Rounding_Rule !== undefined ? Boolean(raw.settings.Rounding_Rule) : empty.settings.Rounding_Rule,
      Total_Program_Credits: Number(raw.settings?.Total_Program_Credits) || empty.settings.Total_Program_Credits,
      Grad_Target_GPA4: Number(raw.settings?.Grad_Target_GPA4) || empty.settings.Grad_Target_GPA4,
    },
    scaleTable,
    semesters: Array.isArray(raw.semesters) ? raw.semesters : [],
    courses: Array.isArray(raw.courses) ? raw.courses : [],
    gradeGroups: Array.isArray(raw.gradeGroups) ? raw.gradeGroups : [],
    gradeItems: Array.isArray(raw.gradeItems) ? raw.gradeItems : [],
    lecturers: Array.isArray(raw.lecturers) ? raw.lecturers : [],
    studyPlans: Array.isArray(raw.studyPlans) ? raw.studyPlans : [],
    quizzes: Array.isArray(raw.quizzes) ? raw.quizzes : [],
    quizQuestions: Array.isArray(raw.quizQuestions) ? raw.quizQuestions : [],
    quizAttempts: Array.isArray(raw.quizAttempts) ? raw.quizAttempts : [],
    courseTopics: Array.isArray(raw.courseTopics) ? raw.courseTopics : [],
    courseMaterials: Array.isArray(raw.courseMaterials) ? raw.courseMaterials : [],
    questionBank: Array.isArray(raw.questionBank) ? raw.questionBank : [],
  };
}

export function loadFromGoogleSheet(): Promise<GasLoadResult> {
  return new Promise((resolve, reject) => {
    const runner = getGasRunner();
    if (!runner) {
      resolve({ hasData: false });
      return;
    }
    runner
      .withSuccessHandler((res) => {
        resolve((res as GasLoadResult) || { hasData: false });
      })
      .withFailureHandler((err) => {
        reject(err instanceof Error ? err : new Error(String((err as { message?: string })?.message || err)));
      })
      .loadPortalData();
  });
}

export function saveToGoogleSheet(data: PortalData): Promise<GasSaveResult> {
  return new Promise((resolve, reject) => {
    const runner = getGasRunner();
    if (!runner) {
      resolve({ ok: true });
      return;
    }
    runner
      .withSuccessHandler((res) => {
        resolve((res as GasSaveResult) || { ok: true });
      })
      .withFailureHandler((err) => {
        reject(err instanceof Error ? err : new Error(String((err as { message?: string })?.message || err)));
      })
      .savePortalData(data);
  });
}
