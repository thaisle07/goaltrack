import { AcademicMetrics, PortalData, PortalSettings } from '../types/academic';
import { MoodleRulesBlockIcon } from './MoodleIcons';
import { useAppLanguage } from '../utils/i18n';

interface SettingsViewProps {
  data: PortalData;
  metrics: AcademicMetrics;
  onUpdateSettings: (patch: Partial<PortalSettings>) => void;
  onResetScale: () => void;
  onResetAllDemoData: () => void;
}

export function SettingsView({
  data,
  metrics,
  onUpdateSettings,
  onResetScale,
  onResetAllDemoData,
}: SettingsViewProps) {
  const { tr } = useAppLanguage();
  const totalProg = Number(data.settings.Total_Program_Credits) || 120;
  const gradTarget = Number(data.settings.Grad_Target_GPA4) || 3.6;
  const doneCr = metrics.cpaCredits;
  const remCr = Math.max(0, totalProg - doneCr);
  const curPoints = (metrics.cpa4 ?? 0) * doneCr;
  const reqRemGpa4 = remCr > 0 ? (gradTarget * totalProg - curPoints) / remCr : null;

  const cardCls = 'bg-white rounded-[1.5px] p-6';

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-[1.5px]">
        <div className="bg-[#F2F2F2] px-4 py-2.5 border-b border-[#EAEAEA] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 flex items-center justify-center shrink-0" aria-hidden="true">
              <MoodleRulesBlockIcon className="w-7 h-7" />
            </span>
            <h1 className="text-[16px] font-bold text-slate-800 tracking-tight">
              {tr('Quy chế điểm UEH và Mô phỏng Tốt nghiệp', 'UEH Grading Rules and Graduation Simulator')}
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onResetAllDemoData}
              className="px-3 py-1.5 rounded-[1.5px] bg-[#7AB800] hover:bg-[#699d00] text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              {tr('Dữ liệu mẫu', 'Load sample data')}
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className={`${cardCls} lg:col-span-7`}>
          <div className="flex items-center justify-between pb-3 mb-4 border-b border-[#EAEAEA]">
            <h2 className="text-base font-bold text-slate-900">
              {tr('Thang điểm UEH', 'UEH Grade Conversion Scale')}
            </h2>
            <button
              onClick={onResetScale}
              className="text-xs font-semibold text-ueh-teal hover:text-[#F26522] transition-colors cursor-pointer"
            >
              {tr('Khôi phục mặc định', 'Reset to default')}
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 px-3 font-semibold">{tr('Hệ 10', '10-pt Scale')}</th>
                  <th className="py-2.5 px-3 font-semibold">{tr('Chữ', 'Letter')}</th>
                  <th className="py-2.5 px-3 font-semibold text-right">{tr('Hệ 4', '4.0 Scale')}</th>
                  <th className="py-2.5 px-3 font-semibold">{tr('Xếp loại', 'Status')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.scaleTable.map((r, i) => (
                  <tr key={r.letter + i}>
                    <td className="py-2.5 px-3 tabular-nums text-slate-700">
                      {r.min10 === 0 ? '< 3.0' : `${r.min10.toFixed(1)} – ${r.max10.toFixed(1)}`}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-900">{r.letter}</td>
                    <td className="py-2.5 px-3 tabular-nums text-right font-semibold text-ueh-teal">
                      {r.gpa4.toFixed(1)}
                    </td>
                    <td
                      className={`py-2.5 px-3 font-semibold ${
                        r.passed ? 'text-ueh-mint' : 'text-ueh-danger'
                      }`}
                    >
                      {r.passed ? tr('Đạt', 'Pass') : tr('Không đạt', 'Fail')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 p-3.5 rounded-[1.5px] bg-slate-50 text-xs text-slate-600 space-y-1">
            <div>
              • {tr(
                'Tối thiểu 2 cột điểm/môn (trừ môn < 2 TC); Quá trình ≤ 70%.',
                'Minimum 2 grade components/course (except < 2 credits); Progress ≤ 70%.'
              )}
            </div>
            <div>
              • {tr(
                'Điểm 0 (QT hoặc CK) khóa trần tối đa 4.9.',
                'A score of 0 (Progress or Final) caps total course score at 4.9.'
              )}
            </div>
            <div>
              • {tr(
                'Điểm môn làm tròn 0.1 trước khi quy đổi chữ và hệ 4.',
                'Course scores round to 0.1 before letter and 4.0 GPA conversion.'
              )}
            </div>
          </div>
        </div>

        <div className="lg:col-span-5 space-y-5">
          <div className={`${cardCls} space-y-4`}>
            <h2 className="text-base font-bold text-slate-900 pb-3 border-b border-[#EAEAEA]">
              {tr('Mô phỏng Tốt nghiệp', 'Graduation Simulator')}
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="settings-total-credits"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  {tr('Tổng TC', 'Total Credits')}
                </label>
                <input
                  id="settings-total-credits"
                  name="totalProgramCredits"
                  type="number"
                  min={30}
                  max={200}
                  value={totalProg}
                  onChange={(e) => onUpdateSettings({ Total_Program_Credits: Number(e.target.value) || 120 })}
                  className="w-full px-3 py-2 rounded-[1.5px] border border-slate-300 bg-white text-slate-900 tabular-nums text-sm focus:border-ueh-teal focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="settings-grad-target"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  {tr('Mục tiêu hệ 4', 'Target 4.0 GPA')}
                </label>
                <select
                  id="settings-grad-target"
                  name="gradTargetGpa4"
                  value={gradTarget}
                  onChange={(e) => onUpdateSettings({ Grad_Target_GPA4: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-[1.5px] border border-slate-300 bg-white text-slate-900 text-sm focus:border-ueh-teal focus:outline-none"
                >
                  <option value={3.6}>{tr('Xuất sắc (≥ 3.60)', 'Excellent (≥ 3.60)')}</option>
                  <option value={3.2}>{tr('Giỏi (≥ 3.20)', 'Very Good (≥ 3.20)')}</option>
                  <option value={2.5}>{tr('Khá (≥ 2.50)', 'Good (≥ 2.50)')}</option>
                </select>
              </div>
            </div>

            <div className="p-4 rounded-[1.5px] bg-ueh-mint-soft space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-600">{tr('Đã chốt:', 'Completed:')}</span>
                <strong className="tabular-nums text-slate-900">
                  {doneCr} / {totalProg} {tr('TC', 'Cr')}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">{tr('CPA hiện tại:', 'Current CPA:')}</span>
                <strong className="tabular-nums text-ueh-teal">
                  {metrics.cpa4 !== null ? metrics.cpa4.toFixed(2) : '—'}
                </strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">{tr('Còn lại:', 'Remaining:')}</span>
                <strong className="tabular-nums text-slate-900">
                  {remCr} {tr('TC', 'Cr')}
                </strong>
              </div>
              <div className="pt-2 border-t border-teal-200 flex items-baseline justify-between">
                <span className="font-semibold text-slate-800">{tr('Cần duy trì:', 'Required GPA:')}</span>
                <span
                  className={`text-xl font-semibold tabular-nums ${
                    reqRemGpa4 !== null && reqRemGpa4 > 4.0 ? 'text-ueh-danger' : 'text-ueh-orange'
                  }`}
                >
                  {reqRemGpa4 === null ? '—' : reqRemGpa4 > 4.0 ? '> 4.00' : Math.max(0, reqRemGpa4).toFixed(2)}
                </span>
              </div>
            </div>
          </div>

          <div className={cardCls}>
            <h3 className="text-sm font-bold text-slate-900 pb-2.5 mb-3 border-b border-[#EAEAEA]">
              {tr('Bảo mật phiên đăng nhập', 'Security and Session Timeout')}
            </h3>
            <div className="space-y-2.5 text-xs">
              <div>
                <label
                  htmlFor="settings-idle-timeout"
                  className="block font-medium text-slate-600 mb-1"
                >
                  {tr('Tự đăng xuất khi không có thao tác', 'Auto sign-out on inactivity')}
                </label>
                <select
                  id="settings-idle-timeout"
                  name="idleTimeoutMin"
                  value={data.settings.Idle_Timeout_Min ?? 15}
                  onChange={(e) => onUpdateSettings({ Idle_Timeout_Min: Number(e.target.value) })}
                  className="w-full px-3 py-2 rounded-[1.5px] border border-slate-300 bg-white text-slate-900 text-xs focus:border-ueh-teal focus:outline-none"
                >
                  <option value={5}>{tr('Sau 5 phút không thao tác', 'After 5 minutes inactive')}</option>
                  <option value={15}>{tr('Sau 15 phút không thao tác · Mặc định', 'After 15 minutes inactive · Default')}</option>
                  <option value={30}>{tr('Sau 30 phút không thao tác', 'After 30 minutes inactive')}</option>
                  <option value={60}>{tr('Sau 60 phút không thao tác', 'After 60 minutes inactive')}</option>
                  <option value={0}>{tr('Không tự động đăng xuất', 'Never auto sign-out')}</option>
                </select>
              </div>
              <p className="text-[11px] text-slate-500 leading-relaxed">
                {tr(
                  'Hệ thống tự động khóa phiên về màn hình Xác minh tài khoản khi bạn rời máy lâu, giúp bảo vệ dữ liệu học tập (tạm hoãn trong lúc đang làm bài thi).',
                  'Automatically locks your session back to Account Verification after inactivity to protect study data (paused during active quizzes).'
                )}
              </p>
            </div>
          </div>

          <div className={cardCls}>
            <h3 className="text-sm font-bold text-slate-900 pb-2.5 mb-3 border-b border-[#EAEAEA]">
              {tr('Xếp loại Hệ 4', '4.0 GPA Standing')}
            </h3>
            <div className="divide-y divide-slate-100 text-xs">
              {[
                ['3.60 – 4.00', tr('Xuất sắc', 'Excellent'), 'text-ueh-mint'],
                ['3.20 – 3.59', tr('Giỏi', 'Very Good'), 'text-ueh-teal'],
                ['2.50 – 3.19', tr('Khá', 'Good'), 'text-ueh-info'],
                ['2.00 – 2.49', tr('Trung bình', 'Average'), 'text-amber-600'],
                ['1.00 – 1.99', tr('Yếu', 'Below Average'), 'text-ueh-orange'],
                ['< 1.00', tr('Kém', 'Poor'), 'text-ueh-danger'],
              ].map(([range, rank, color]) => (
                <div key={range} className="py-2 flex items-center justify-between">
                  <span className="tabular-nums text-slate-600">{range}</span>
                  <span className={`font-semibold ${color}`}>{rank}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
