// This flow reads files locally and sends parsed rows. Only its existing row
// limit applies; the other document readers' byte caps are not its policy.
export const MAX_EXCLUSION_BYTES = null;
export const MAX_EXCLUSION_ROWS = 2000;
export const EXCLUSION_UPLOAD_GUIDANCE = {
  en: 'Supported formats: .xlsx and .csv. Maximum 2,000 rows per file. No separate file-size limit is configured for this upload.',
  ar: 'الصيغ المدعومة: .xlsx و.csv. الحد الأقصى 2000 صف لكل ملف. لا يوجد حد مستقل مُهيّأ لحجم الملف في هذا الرفع.'
};
export function validateExclusionFile(file) {
  if (!/\.(xlsx|csv)$/i.test(file.name)) return { en: 'The file must be .xlsx or .csv.', ar: 'الملف يجب أن يكون .xlsx أو .csv.' };
  return null;
}
