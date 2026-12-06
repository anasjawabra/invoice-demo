/** Translate known, unchanged system labels while preserving user-authored names. */
export function displayPlanName(plan, lang = 'ar') {
  if (!plan) return '';
  const name = plan.name || plan.content?.name || '';
  if (lang !== 'en') return name;
  if (plan.nameEn) return plan.nameEn;
  if (plan.isSystem && plan.id === 'plan-5eed2026' && /^خطة تحصيل \d{4} — توضيحية \(بيانات توضيحية\)$/.test(name)) return `${name.match(/\d{4}/)[0]} Collection Plan — illustrative (demo data)`;
  return name;
}
