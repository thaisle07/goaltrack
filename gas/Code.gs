/**
 * GoalTrack UEH — Google Apps Script Backend (Google Sheets Database)
 * Dán vào file Mã.gs (hoặc Code.gs) trong Google Apps Script gắn với Google Sheet.
 */

// Để trống '' để tự động dùng Google Sheet đang gắn với Apps Script.
// Chỉ điền ID Sheet nếu bạn triển khai Apps Script độc lập (không gắn với Sheet).
var SPREADSHEET_ID = '';

var SHEET_DEFS = {
  Config: ['Key', 'Value'],
  ScaleTable: ['min10', 'max10', 'letter', 'gpa4', 'label', 'passed'],
  Semesters: [
    'Semester_ID',
    'Semester_Name',
    'Academic_Year',
    'Target_GPA_10',
    'Target_GPA_4',
    'Status',
    'Note',
  ],
  Courses: [
    'Course_ID',
    'Semester_ID',
    'Course_Code',
    'Course_Name',
    'Credits',
    'Lecturer_ID',
    'Progress_Weight',
    'Final_Weight',
    'Final_Exam_Score',
    'Target_Score_10',
    'Exclude_GPA',
    'Status',
    'Resource_Link',
    'Retake_Of_ID',
    'Progress_Equal_Mode',
    'Progress_Weight_Mode',
    'Exam_Date',
    'Exam_Time',
    'Exam_Room',
    'Exam_Duration_Min',
    'Exam_Format',
    'Exam_Format_Custom',
    'Final_Exam_Grading_Method',
  ],
  GradeGroups: [
    'Group_ID',
    'Course_ID',
    'Group_Name',
    'Category',
    'Group_Weight',
    'Equal_Sub_Mode',
  ],
  GradeItems: [
    'Item_ID',
    'Course_ID',
    'Group_ID',
    'Item_Name',
    'Category',
    'Sub_Weight',
    'Score',
    'Deadline_Date',
    'Note',
  ],
  Lecturers: [
    'Lecturer_ID',
    'Full_Name',
    'Department',
    'Email',
    'Difficulty_Rating',
    'Tags',
    'Senior_Reviews',
    'High_Score_Tips',
  ],
  StudyPlans: [
    'Plan_ID',
    'Course_ID',
    'Title',
    'Plan_Date',
    'Start_Time',
    'End_Time',
    'Plan_Type',
    'Is_Done',
    'Note',
  ],
  Quizzes: [
    'Quiz_ID',
    'Course_ID',
    'Title',
    'Section_Name',
    'Description',
    'Open_At',
    'Close_At',
    'Time_Limit_Min',
    'Auto_Submit_On_Expire',
    'Max_Attempts',
    'Grade_Method',
    'Pass_Score_10',
    'Questions_Per_Page',
    'Random_Count',
    'Shuffle_Questions',
    'Shuffle_Options',
    'Allow_Review',
    'Exam_Mode',
    'Is_Done',
    'Order_Index',
    'Target_Grade_Item_ID',
    'Created_At',
  ],
  CourseTopics: ['Topic_ID', 'Course_ID', 'Title', 'Order_Index'],
  CourseMaterials: [
    'Material_ID',
    'Course_ID',
    'Topic_Name',
    'Title',
    'Material_Type',
    'Url',
    'File_Name',
    'File_Data_Url',
    'Content',
    'Highlight_Warning',
    'Is_Completed',
    'Is_Pinned',
    'Order_Index',
    'Created_At',
  ],
  QuestionBank: [
    'Bank_ID',
    'Course_ID',
    'Category',
    'Question_Type',
    'Prompt',
    'Image_Data_Url',
    'Options_JSON',
    'Correct_Option_Ids_JSON',
    'Points',
    'Explanation',
    'Created_At',
  ],
  QuizQuestions: [
    'Question_ID',
    'Quiz_ID',
    'Section',
    'Question_Type',
    'Prompt',
    'Image_Data_Url',
    'Options_JSON',
    'Correct_Option_Ids_JSON',
    'Points',
    'Explanation',
    'Order_Index',
  ],
  QuizAttempts: [
    'Attempt_ID',
    'Quiz_ID',
    'Course_ID',
    'Started_At',
    'Submitted_At',
    'Duration_Sec',
    'Status',
    'Question_Order_JSON',
    'Option_Order_JSON',
    'Answers_JSON',
    'Earned_Points',
    'Total_Points',
    'Score_10',
    'Correct_Count',
    'Total_Count',
  ],
};

var NUMERIC_COLS = {
  min10: true,
  max10: true,
  gpa4: true,
  Target_GPA_10: true,
  Target_GPA_4: true,
  Credits: true,
  Progress_Weight: true,
  Final_Weight: true,
  Final_Exam_Score: true,
  Target_Score_10: true,
  Exam_Duration_Min: true,
  Group_Weight: true,
  Sub_Weight: true,
  Score: true,
  Difficulty_Rating: true,
  Time_Limit_Min: true,
  Max_Attempts: true,
  Pass_Score_10: true,
  Questions_Per_Page: true,
  Random_Count: true,
  Points: true,
  Order_Index: true,
  Duration_Sec: true,
  Earned_Points: true,
  Total_Points: true,
  Score_10: true,
  Correct_Count: true,
  Total_Count: true,
};

var BOOLEAN_COLS = {
  passed: true,
  Exclude_GPA: true,
  Progress_Equal_Mode: true,
  Equal_Sub_Mode: true,
  Is_Done: true,
  Is_Completed: true,
  Is_Pinned: true,
  Auto_Submit_On_Expire: true,
  Shuffle_Questions: true,
  Shuffle_Options: true,
  Allow_Review: true,
};

var NULLABLE_NUMBER_COLS = {
  Final_Exam_Score: true,
  Score: true,
};

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('UEH GoalTrack — Hệ thống Học & Thi trực tuyến')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getSpreadsheet_() {
  var ss = SPREADSHEET_ID
    ? SpreadsheetApp.openById(SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) {
    throw new Error(
      'Không tìm thấy Google Sheet liên kết. Hãy mở Google Sheet → Tiện ích mở rộng → Apps Script.'
    );
  }
  return ss;
}

function ensureSheets_(ss) {
  var names = Object.keys(SHEET_DEFS);
  for (var i = 0; i < names.length; i++) {
    var name = names[i];
    var headers = SHEET_DEFS[name];
    var sheet = ss.getSheetByName(name);
    if (!sheet) {
      sheet = ss.insertSheet(name);
    }
    if (sheet.getLastRow() === 0) {
      var headerRange = sheet.getRange(1, 1, 1, headers.length);
      headerRange.setValues([headers]);
      headerRange
        .setBackground('#005F69')
        .setFontColor('#FFFFFF')
        .setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  }

  // Dọn các sheet trống mặc định (Sheet1 / Trang tính1) nếu vừa tạo DB mới
  var defaultNames = ['Sheet1', 'Trang tính1'];
  for (var d = 0; d < defaultNames.length; d++) {
    var defSheet = ss.getSheetByName(defaultNames[d]);
    if (defSheet && defSheet.getLastRow() === 0 && ss.getSheets().length > 1) {
      ss.deleteSheet(defSheet);
    }
  }
}

function toStringCell_(val, ss, colName) {
  if (val === null || val === undefined) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    var tz = ss.getSpreadsheetTimeZone();
    if (colName === 'Exam_Time' || colName === 'Start_Time' || colName === 'End_Time') {
      return Utilities.formatDate(val, tz, 'HH:mm');
    }
    if (
      colName === 'Open_At' ||
      colName === 'Close_At' ||
      colName === 'Started_At' ||
      colName === 'Submitted_At' ||
      colName === 'Created_At'
    ) {
      return Utilities.formatDate(val, tz, "yyyy-MM-dd'T'HH:mm");
    }
    return Utilities.formatDate(val, tz, 'yyyy-MM-dd');
  }
  return String(val);
}

function toBooleanCell_(val) {
  if (typeof val === 'boolean') return val;
  var s = String(val || '').trim().toUpperCase();
  return s === 'TRUE' || s === '1' || s === 'YES';
}

function safeJsonParse_(raw, fallback) {
  if (!raw) return fallback;
  try {
    var parsed = JSON.parse(String(raw));
    return parsed !== null && parsed !== undefined ? parsed : fallback;
  } catch (e) {
    return fallback;
  }
}

function safeJsonStringify_(val, fallbackStr) {
  try {
    var s = JSON.stringify(val);
    if (s.length > 49000) {
      return fallbackStr || '[]';
    }
    return s;
  } catch (e) {
    return fallbackStr || '[]';
  }
}

function readTable_(ss, sheetName) {
  var sheet = ss.getSheetByName(sheetName);
  var expectedHeaders = SHEET_DEFS[sheetName];
  if (!sheet || sheet.getLastRow() <= 1) return [];

  var lastRow = sheet.getLastRow();
  var lastCol = Math.max(sheet.getLastColumn(), expectedHeaders.length);
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var fileHeaders = values[0];
  var colIndex = {};
  for (var c = 0; c < fileHeaders.length; c++) {
    var h = String(fileHeaders[c] || '').trim();
    if (h) colIndex[h] = c;
  }

  var rows = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var isBlank = true;
    for (var k = 0; k < expectedHeaders.length; k++) {
      var idx = colIndex[expectedHeaders[k]];
      if (idx !== undefined && row[idx] !== '' && row[idx] !== null && row[idx] !== undefined) {
        isBlank = false;
        break;
      }
    }
    if (isBlank) continue;

    var obj = {};
    for (var j = 0; j < expectedHeaders.length; j++) {
      var col = expectedHeaders[j];
      var cIdx = colIndex[col];
      var cell = cIdx !== undefined ? row[cIdx] : '';

      if (NULLABLE_NUMBER_COLS[col]) {
        if (cell === '' || cell === null || cell === undefined) {
          obj[col] = null;
        } else {
          var n = Number(cell);
          obj[col] = isNaN(n) ? null : n;
        }
      } else if (NUMERIC_COLS[col]) {
        var num = Number(cell);
        obj[col] = cell === '' || isNaN(num) ? 0 : num;
      } else if (BOOLEAN_COLS[col]) {
        obj[col] = toBooleanCell_(cell);
      } else {
        obj[col] = toStringCell_(cell, ss, col);
      }
    }
    rows.push(obj);
  }
  return rows;
}

function writeTable_(ss, sheetName, records) {
  var sheet = ss.getSheetByName(sheetName);
  var headers = SHEET_DEFS[sheetName];
  var list = Array.isArray(records) ? records : [];

  // Cập nhật header chuẩn
  sheet
    .getRange(1, 1, 1, headers.length)
    .setValues([headers])
    .setBackground('#005F69')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold');
  sheet.setFrozenRows(1);

  var maxRows = sheet.getLastRow();
  if (maxRows > 1) {
    sheet.getRange(2, 1, maxRows - 1, Math.max(sheet.getLastColumn(), headers.length)).clearContent();
  }

  if (list.length === 0) return;

  var matrix = [];
  for (var r = 0; r < list.length; r++) {
    var item = list[r] || {};
    var row = [];
    for (var c = 0; c < headers.length; c++) {
      var col = headers[c];
      var v = item[col];
      if (NULLABLE_NUMBER_COLS[col]) {
        row.push(v === null || v === undefined || v === '' ? '' : Number(v));
      } else if (NUMERIC_COLS[col]) {
        row.push(v === null || v === undefined || v === '' ? 0 : Number(v));
      } else if (BOOLEAN_COLS[col]) {
        row.push(Boolean(v));
      } else {
        row.push(v === null || v === undefined ? '' : String(v));
      }
    }
    matrix.push(row);
  }

  var dataRange = sheet.getRange(2, 1, matrix.length, headers.length);
  // Định dạng text cho các cột chuỗi (giữ nguyên số 0 đầu MSSV, ngày YYYY-MM-DD, giờ HH:mm, JSON)
  for (var colIdx = 0; colIdx < headers.length; colIdx++) {
    var colName = headers[colIdx];
    if (!NUMERIC_COLS[colName] && !BOOLEAN_COLS[colName]) {
      sheet.getRange(2, colIdx + 1, matrix.length, 1).setNumberFormat('@');
    }
  }
  dataRange.setValues(matrix);
}

function hydrateQuizQuestions_(rawRows) {
  var out = [];
  for (var i = 0; i < rawRows.length; i++) {
    var r = rawRows[i];
    out.push({
      Question_ID: r.Question_ID,
      Quiz_ID: r.Quiz_ID,
      Section: r.Section || 'Chung',
      Question_Type: r.Question_Type === 'multiple' ? 'multiple' : 'single',
      Prompt: r.Prompt || '',
      Image_Data_Url: r.Image_Data_Url || '',
      Options: safeJsonParse_(r.Options_JSON, []),
      Correct_Option_Ids: safeJsonParse_(r.Correct_Option_Ids_JSON, []),
      Points: Number(r.Points) || 1,
      Explanation: r.Explanation || '',
      Order_Index: Number(r.Order_Index) || i + 1,
    });
  }
  return out;
}

function serializeQuizQuestions_(questions) {
  var list = Array.isArray(questions) ? questions : [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var q = list[i] || {};
    out.push({
      Question_ID: q.Question_ID || '',
      Quiz_ID: q.Quiz_ID || '',
      Section: q.Section || 'Chung',
      Question_Type: q.Question_Type === 'multiple' ? 'multiple' : 'single',
      Prompt: q.Prompt || '',
      Image_Data_Url: q.Image_Data_Url || '',
      Options_JSON: safeJsonStringify_(q.Options || [], '[]'),
      Correct_Option_Ids_JSON: safeJsonStringify_(q.Correct_Option_Ids || [], '[]'),
      Points: Number(q.Points) || 1,
      Explanation: q.Explanation || '',
      Order_Index: Number(q.Order_Index) || i + 1,
    });
  }
  return out;
}

function hydrateQuizAttempts_(rawRows) {
  var out = [];
  for (var i = 0; i < rawRows.length; i++) {
    var r = rawRows[i];
    out.push({
      Attempt_ID: r.Attempt_ID,
      Quiz_ID: r.Quiz_ID,
      Course_ID: r.Course_ID,
      Started_At: r.Started_At || '',
      Submitted_At: r.Submitted_At || '',
      Duration_Sec: Number(r.Duration_Sec) || 0,
      Status: r.Status === 'submitted' ? 'submitted' : 'in_progress',
      Question_Order: safeJsonParse_(r.Question_Order_JSON, []),
      Option_Order: safeJsonParse_(r.Option_Order_JSON, {}),
      Answers: safeJsonParse_(r.Answers_JSON, {}),
      Earned_Points: Number(r.Earned_Points) || 0,
      Total_Points: Number(r.Total_Points) || 0,
      Score_10: Number(r.Score_10) || 0,
      Correct_Count: Number(r.Correct_Count) || 0,
      Total_Count: Number(r.Total_Count) || 0,
    });
  }
  return out;
}

function serializeQuizAttempts_(attempts) {
  var list = Array.isArray(attempts) ? attempts : [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var a = list[i] || {};
    out.push({
      Attempt_ID: a.Attempt_ID || '',
      Quiz_ID: a.Quiz_ID || '',
      Course_ID: a.Course_ID || '',
      Started_At: a.Started_At || '',
      Submitted_At: a.Submitted_At || '',
      Duration_Sec: Number(a.Duration_Sec) || 0,
      Status: a.Status === 'submitted' ? 'submitted' : 'in_progress',
      Question_Order_JSON: safeJsonStringify_(a.Question_Order || [], '[]'),
      Option_Order_JSON: safeJsonStringify_(a.Option_Order || {}, '{}'),
      Answers_JSON: safeJsonStringify_(a.Answers || {}, '{}'),
      Earned_Points: Number(a.Earned_Points) || 0,
      Total_Points: Number(a.Total_Points) || 0,
      Score_10: Number(a.Score_10) || 0,
      Correct_Count: Number(a.Correct_Count) || 0,
      Total_Count: Number(a.Total_Count) || 0,
    });
  }
  return out;
}

function hydrateQuestionBank_(rawRows) {
  var out = [];
  for (var i = 0; i < rawRows.length; i++) {
    var r = rawRows[i];
    out.push({
      Bank_ID: r.Bank_ID,
      Course_ID: r.Course_ID,
      Category: r.Category || 'Chung',
      Question_Type: r.Question_Type === 'multiple' ? 'multiple' : 'single',
      Prompt: r.Prompt || '',
      Image_Data_Url: r.Image_Data_Url || '',
      Options: safeJsonParse_(r.Options_JSON, []),
      Correct_Option_Ids: safeJsonParse_(r.Correct_Option_Ids_JSON, []),
      Points: Number(r.Points) || 1,
      Explanation: r.Explanation || '',
      Created_At: r.Created_At || '',
    });
  }
  return out;
}

function serializeQuestionBank_(items) {
  var list = Array.isArray(items) ? items : [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var b = list[i] || {};
    out.push({
      Bank_ID: b.Bank_ID || '',
      Course_ID: b.Course_ID || '',
      Category: b.Category || 'Chung',
      Question_Type: b.Question_Type === 'multiple' ? 'multiple' : 'single',
      Prompt: b.Prompt || '',
      Image_Data_Url: b.Image_Data_Url || '',
      Options_JSON: safeJsonStringify_(b.Options || [], '[]'),
      Correct_Option_Ids_JSON: safeJsonStringify_(b.Correct_Option_Ids || [], '[]'),
      Points: Number(b.Points) || 1,
      Explanation: b.Explanation || '',
      Created_At: b.Created_At || '',
    });
  }
  return out;
}

function loadPortalData() {
  var ss = getSpreadsheet_();
  ensureSheets_(ss);

  var configSheet = ss.getSheetByName('Config');
  var cfg = {};
  if (configSheet && configSheet.getLastRow() > 1) {
    var cfgValues = configSheet.getRange(2, 1, configSheet.getLastRow() - 1, 2).getValues();
    for (var i = 0; i < cfgValues.length; i++) {
      var k = String(cfgValues[i][0] || '').trim();
      if (k) cfg[k] = toStringCell_(cfgValues[i][1], ss, k);
    }
  }

  var scaleTable = readTable_(ss, 'ScaleTable');
  var semesters = readTable_(ss, 'Semesters');
  var courses = readTable_(ss, 'Courses');
  var gradeGroups = readTable_(ss, 'GradeGroups');
  var gradeItems = readTable_(ss, 'GradeItems');
  var lecturers = readTable_(ss, 'Lecturers');
  var studyPlans = readTable_(ss, 'StudyPlans');
  var quizzes = readTable_(ss, 'Quizzes');
  var quizQuestions = hydrateQuizQuestions_(readTable_(ss, 'QuizQuestions'));
  var quizAttempts = hydrateQuizAttempts_(readTable_(ss, 'QuizAttempts'));
  var courseTopics = readTable_(ss, 'CourseTopics');
  var courseMaterials = readTable_(ss, 'CourseMaterials');
  var questionBank = hydrateQuestionBank_(readTable_(ss, 'QuestionBank'));

  var hasData =
    Boolean(cfg.onboardingCompleted) ||
    semesters.length > 0 ||
    courses.length > 0 ||
    lecturers.length > 0 ||
    scaleTable.length > 0 ||
    quizzes.length > 0;

  if (!hasData) {
    return { hasData: false };
  }

  return {
    hasData: true,
    data: {
      onboardingCompleted: toBooleanCell_(cfg.onboardingCompleted),
      profile: {
        fullName: cfg.profile_fullName || '',
        studentId: cfg.profile_studentId || '',
        major: cfg.profile_major || '',
        className: cfg.profile_className || '',
        cohort: cfg.profile_cohort || '',
        email: cfg.profile_email || '',
        faculty: cfg.profile_faculty || '',
      },
      settings: {
        Default_Scale: cfg.settings_Default_Scale === '10' ? '10' : '4',
        Rounding_Rule:
          cfg.settings_Rounding_Rule !== undefined ? toBooleanCell_(cfg.settings_Rounding_Rule) : true,
        Total_Program_Credits: Number(cfg.settings_Total_Program_Credits) || 120,
        Grad_Target_GPA4: Number(cfg.settings_Grad_Target_GPA4) || 3.6,
        Theme: cfg.settings_Theme === 'dark' ? 'dark' : 'light',
      },
      scaleTable: scaleTable,
      semesters: semesters,
      courses: courses,
      gradeGroups: gradeGroups,
      gradeItems: gradeItems,
      lecturers: lecturers,
      studyPlans: studyPlans,
      quizzes: quizzes,
      quizQuestions: quizQuestions,
      quizAttempts: quizAttempts,
      courseTopics: courseTopics,
      courseMaterials: courseMaterials,
      questionBank: questionBank,
    },
  };
}

function savePortalData(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var ss = getSpreadsheet_();
    ensureSheets_(ss);

    var data = payload || {};
    var profile = data.profile || {};
    var settings = data.settings || {};

    var configRows = [
      ['onboardingCompleted', Boolean(data.onboardingCompleted) ? 'TRUE' : 'FALSE'],
      ['profile_fullName', String(profile.fullName || '')],
      ['profile_studentId', String(profile.studentId || '')],
      ['profile_major', String(profile.major || '')],
      ['profile_className', String(profile.className || '')],
      ['profile_cohort', String(profile.cohort || '')],
      ['profile_email', String(profile.email || '')],
      ['profile_faculty', String(profile.faculty || '')],
      ['settings_Default_Scale', settings.Default_Scale === '10' ? '10' : '4'],
      ['settings_Rounding_Rule', settings.Rounding_Rule !== false ? 'TRUE' : 'FALSE'],
      ['settings_Total_Program_Credits', String(Number(settings.Total_Program_Credits) || 120)],
      ['settings_Grad_Target_GPA4', String(Number(settings.Grad_Target_GPA4) || 3.6)],
      ['settings_Theme', settings.Theme === 'dark' ? 'dark' : 'light'],
      ['updatedAt', new Date().toISOString()],
    ];

    var cfgSheet = ss.getSheetByName('Config');
    cfgSheet
      .getRange(1, 1, 1, 2)
      .setValues([SHEET_DEFS.Config])
      .setBackground('#005F69')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold');
    cfgSheet.setFrozenRows(1);
    if (cfgSheet.getLastRow() > 1) {
      cfgSheet.getRange(2, 1, cfgSheet.getLastRow() - 1, 2).clearContent();
    }
    var cfgRange = cfgSheet.getRange(2, 1, configRows.length, 2);
    cfgRange.setNumberFormat('@');
    cfgRange.setValues(configRows);

    writeTable_(ss, 'ScaleTable', data.scaleTable);
    writeTable_(ss, 'Semesters', data.semesters);
    writeTable_(ss, 'Courses', data.courses);
    writeTable_(ss, 'GradeGroups', data.gradeGroups);
    writeTable_(ss, 'GradeItems', data.gradeItems);
    writeTable_(ss, 'Lecturers', data.lecturers);
    writeTable_(ss, 'StudyPlans', data.studyPlans);
    writeTable_(ss, 'Quizzes', data.quizzes);
    writeTable_(ss, 'QuizQuestions', serializeQuizQuestions_(data.quizQuestions));
    writeTable_(ss, 'QuizAttempts', serializeQuizAttempts_(data.quizAttempts));
    writeTable_(ss, 'CourseTopics', data.courseTopics);
    writeTable_(ss, 'CourseMaterials', data.courseMaterials);
    writeTable_(ss, 'QuestionBank', serializeQuestionBank_(data.questionBank));

    SpreadsheetApp.flush();
    return { ok: true, savedAt: new Date().toISOString() };
  } finally {
    lock.releaseLock();
  }
}
