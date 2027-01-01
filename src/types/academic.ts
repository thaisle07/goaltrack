export type GradeScaleMode = '4' | '10';

export type SemesterStatus = 'Active' | 'Completed' | 'Planned' | 'Archived';

export type GradeCategory =
  | 'Nhóm'
  | 'Cá nhân'
  | 'Chuyên cần'
  | 'Giữa kỳ'
  | 'Tiểu luận'
  | 'Thuyết trình';

export interface ScaleTier {
  min10: number;
  max10: number;
  letter: string;
  gpa4: number;
  label: string;
  passed: boolean;
}

export interface PortalSettings {
  Default_Scale: GradeScaleMode;
  Rounding_Rule: boolean;
  Total_Program_Credits: number;
  Grad_Target_GPA4: number;
  Theme?: 'light' | 'dark';
  Idle_Timeout_Min?: number;
}

export interface Semester {
  Semester_ID: string;
  Semester_Name: string;
  Academic_Year: string;
  Target_GPA_10: number;
  Target_GPA_4: number;
  Status: SemesterStatus;
  Note: string;
}

export type StudyPlanType = 'Ôn thi' | 'Làm bài' | 'Luyện đề' | 'Tổng hợp';

export type ProgressWeightMode = 'inner_pct' | 'course_pct' | 'equal';

export type ExamFormatType =
  | 'Trắc nghiệm'
  | 'Tự luận'
  | 'Trắc nghiệm & Tự luận'
  | 'Thi tại phòng máy tính'
  | 'Tiểu luận thuyết trình'
  | 'Tiểu luận không thuyết trình'
  | 'Khác';

export interface Course {
  Course_ID: string;
  Semester_ID: string;
  Course_Code: string;
  Course_Name: string;
  Credits: number;
  Lecturer_ID: string;
  Progress_Weight: number;
  Final_Weight: number;
  Final_Exam_Score: number | null;
  Target_Score_10: number;
  Exclude_GPA: boolean;
  Status: 'Active' | 'Completed' | 'Planned';
  Resource_Link: string;
  Retake_Of_ID: string;
  Progress_Equal_Mode: boolean;
  Progress_Weight_Mode?: ProgressWeightMode;
  Exam_Date?: string;
  Exam_Time?: string;
  Exam_Room?: string;
  Exam_Duration_Min?: number;
  Exam_Format?: ExamFormatType | '';
  Exam_Format_Custom?: string;
  Final_Exam_Grading_Method?: string;
}

export interface StudyPlan {
  Plan_ID: string;
  Course_ID: string;
  Title: string;
  Plan_Date: string;
  Start_Time: string;
  End_Time: string;
  Plan_Type: StudyPlanType;
  Is_Done: boolean;
  Note: string;
}

export interface GradeGroup {
  Group_ID: string;
  Course_ID: string;
  Group_Name: string;
  Category: GradeCategory;
  Group_Weight: number;
  Equal_Sub_Mode: boolean;
}

export interface GradeItem {
  Item_ID: string;
  Course_ID: string;
  Group_ID?: string;
  Item_Name: string;
  Category: GradeCategory;
  Sub_Weight: number;
  Score: number | null;
  Deadline_Date: string;
  Note: string;
}

export interface Lecturer {
  Lecturer_ID: string;
  Full_Name: string;
  Department: string;
  Email: string;
  Difficulty_Rating: number;
  Tags: string;
  Senior_Reviews: string;
  High_Score_Tips: string;
}

export interface StudentProfile {
  fullName: string;
  studentId: string;
  major: string;
  className: string;
  cohort: string;
  email: string;
  faculty: string;
}

export type QuizQuestionType =
  | 'single'
  | 'multiple'
  | 'true_false'
  | 'matching'
  | 'short_answer'
  | 'drag_drop_text';

export type QuizGradeMethod = 'highest' | 'average' | 'first' | 'last';

export type QuizExamMode = 'practice' | 'exam';

export interface QuizOption {
  id: string;
  text: string;
}

export interface QuizMatchingPair {
  id: string;
  prompt: string;
  match: string;
}

export interface QuizQuestion {
  Question_ID: string;
  Quiz_ID: string;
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
  Order_Index: number;
}

export interface Quiz {
  Quiz_ID: string;
  Course_ID: string;
  Title: string;
  Section_Name: string;
  Description: string;
  Open_At: string;
  Close_At: string;
  Time_Limit_Min: number;
  Auto_Submit_On_Expire: boolean;
  Max_Attempts: number;
  Grade_Method: QuizGradeMethod;
  Pass_Score_10: number;
  Questions_Per_Page: number;
  Random_Count: number;
  Shuffle_Questions: boolean;
  Shuffle_Options: boolean;
  Allow_Review: boolean;
  Exam_Mode?: QuizExamMode;
  Is_Done?: boolean;
  Order_Index?: number;
  Target_Grade_Item_ID?: string;
  Created_At: string;
}

export type CourseMaterialType = 'pdf' | 'word' | 'excel' | 'ppt' | 'link' | 'note' | 'announcement' | 'folder';

export interface CourseTopic {
  Topic_ID: string;
  Course_ID: string;
  Title: string;
  Order_Index: number;
}

export interface CourseFolderItem {
  id: string;
  title: string;
  itemType: 'file' | 'link' | 'embed';
  url?: string;
  embedUrl?: string;
  fileName?: string;
  fileDataUrl?: string;
  driveFileId?: string;
  driveWebViewLink?: string;
  sizeBytes?: number;
  addedAt: string;
}

export interface CourseMaterial {
  Material_ID: string;
  Course_ID: string;
  Topic_Name: string;
  Title: string;
  Material_Type: CourseMaterialType;
  Url?: string;
  Embed_Url?: string;
  File_Name?: string;
  File_Data_Url?: string;
  Drive_File_Id?: string;
  Drive_Web_View_Link?: string;
  File_Size_Bytes?: number;
  Folder_Items?: CourseFolderItem[];
  Content?: string;
  Highlight_Warning?: string;
  Is_Completed?: boolean;
  Is_Pinned?: boolean;
  Order_Index: number;
  Created_At: string;
}

export interface QuestionBankItem {
  Bank_ID: string;
  Course_ID: string;
  Category: string;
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
  Created_At: string;
}

export interface QuizAttemptAnswer {
  selectedOptionIds: string[];
  textAnswer?: string;
  matchingAnswers?: Record<string, string>;
  dragDropAnswers?: Record<string, string>;
  flagged?: boolean;
}

export interface QuizAttempt {
  Attempt_ID: string;
  Quiz_ID: string;
  Course_ID: string;
  Started_At: string;
  Submitted_At: string;
  Duration_Sec: number;
  Status: 'in_progress' | 'submitted';
  Question_Order: string[];
  Option_Order: Record<string, string[]>;
  Answers: Record<string, QuizAttemptAnswer>;
  Earned_Points: number;
  Total_Points: number;
  Score_10: number;
  Correct_Count: number;
  Total_Count: number;
}

export interface PortalData {
  onboardingCompleted?: boolean;
  profile: StudentProfile;
  settings: PortalSettings;
  scaleTable: ScaleTier[];
  semesters: Semester[];
  courses: Course[];
  gradeGroups?: GradeGroup[];
  gradeItems: GradeItem[];
  lecturers: Lecturer[];
  studyPlans: StudyPlan[];
  quizzes?: Quiz[];
  quizQuestions?: QuizQuestion[];
  quizAttempts?: QuizAttempt[];
  courseTopics?: CourseTopic[];
  courseMaterials?: CourseMaterial[];
  questionBank?: QuestionBankItem[];
}

export type CourseStatusCode =
  | 'safe'
  | 'focus'
  | 'pressure'
  | 'impossible'
  | 'completed_pass'
  | 'completed_fail';

export interface GradeGroupStat {
  group: GradeGroup;
  items: GradeItem[];
  avg: number | null;
  gradedCount: number;
  totalCount: number;
  childWeightSum: number;
  effectiveCoursePct: number;
}

export interface CourseAnalysis {
  items: GradeItem[];
  groups: GradeGroupStat[];
  standaloneItems: GradeItem[];
  itemEffectiveCoursePct: Record<string, number>;
  weightMode: ProgressWeightMode;
  topLevelWeightSum: number;
  expectedWeightSum: number;
  totalComponents: number;
  gradedComponents: number;
  qtAvg: number | null;
  finalScore: number | null;
  sCurr: number;
  wGraded: number;
  wRemain: number;
  maxScore: number;
  isFullyGraded: boolean;
  finalTotal10: number | null;
  displayScore10: number | null;
  converted: ScaleTier | { letter: string; gpa4: number | null; label: string; passed: boolean | null; min10: number; max10: number };
  xReqTarget: number | null;
  xReqPass: number | null;
  xReqBPlus: number | null;
  xReqA: number | null;
  finalOnlyTarget: number | null;
  uehZeroCapTriggered: boolean;
  uehWarnings: string[];
  statusCode: CourseStatusCode;
  statusLabel: string;
  statusColorClass: string;
  adviceText: string;
}

export interface SemesterStat {
  semester: Semester;
  courseCount: number;
  gpa10: number | null;
  gpa4: number | null;
  projectedGpa10: number | null;
  projectedGpa4: number | null;
  completionPct: number;
}

export interface AcademicMetrics {
  courseMap: Record<string, { course: Course; analysis: CourseAnalysis }>;
  supersededIds: Set<string>;
  cpa10: number | null;
  cpa4: number | null;
  cpaCredits: number;
  passedCreditsAll: number;
  excludedCompletedCredits: number;
  activeCreditsAll: number;
  semesterStats: SemesterStat[];
  activeSemStat: SemesterStat | null;
}

export type PortalView =
  | 'dashboard'
  | 'schedule'
  | 'courses'
  | 'materials'
  | 'courseDetail'
  | 'courseStudio'
  | 'quiz'
  | 'quizEditor'
  | 'friends'
  | 'lecturers'
  | 'settings';

export interface RegisteredAccount {
  accountId: string;
  email: string;
  passwordHash: string;
  hasPassword: boolean;
  profile: StudentProfile;
  createdAt: string;
}

export interface FriendRequest {
  id: string;
  fromAccountId: string;
  fromStudentId: string;
  fromName: string;
  fromMajor: string;
  toAccountId: string;
  toStudentId: string;
  toName: string;
  toMajor: string;
  status: 'pending' | 'accepted' | 'declined';
  createdAt: string;
  updatedAt: string;
}

export type SharedPayloadKind = 'material' | 'quiz' | 'course';

export interface SharedCourseBundle {
  courseCode: string;
  courseName: string;
  credits: number;
  examFormat?: ExamFormatType | '';
  examFormatCustom?: string;
  finalExamGradingMethod?: string;
  resourceLink?: string;
  topics: { Title: string; Order_Index: number }[];
  materials: Omit<CourseMaterial, 'Material_ID' | 'Course_ID' | 'Created_At'>[];
  quizzes: {
    quiz: Omit<Quiz, 'Quiz_ID' | 'Course_ID' | 'Created_At' | 'Target_Grade_Item_ID'>;
    questions: Omit<QuizQuestion, 'Question_ID' | 'Quiz_ID'>[];
  }[];
}

export interface SharedItemRecord {
  shareId: string;
  kind: SharedPayloadKind;
  title: string;
  subtitle: string;
  message?: string;
  fromAccountId: string;
  fromStudentId: string;
  fromName: string;
  toAccountId: string;
  toStudentId: string;
  toName: string;
  courseCodeHint?: string;
  courseNameHint?: string;
  material?: Omit<CourseMaterial, 'Material_ID' | 'Course_ID' | 'Created_At'>;
  quiz?: Omit<Quiz, 'Quiz_ID' | 'Course_ID' | 'Created_At' | 'Target_Grade_Item_ID'>;
  quizQuestions?: Omit<QuizQuestion, 'Question_ID' | 'Quiz_ID'>[];
  courseBundle?: SharedCourseBundle;
  status: 'unread' | 'imported';
  createdAt: string;
}

