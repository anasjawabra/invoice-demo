import { Link } from 'react-router-dom';

// BudgetNavigation's heading / task-view anatomy from Finance, with IIM's
// permission-filtered destinations and originating-list active state.
export default function WorkspaceNavigation({ group, isActive }) {
  if (!group || group.items.length < 2) return null;
  return <section className="budget-navigation" aria-label={group.label}>
    <div className="budget-navigation-heading"><strong>{group.label}</strong></div>
    <nav aria-label={group.label} className="budget-view-links">
      {group.items.map(item => <Link key={item.to} to={item.to} aria-current={isActive(item) ? 'page' : undefined}>{item.label}</Link>)}
    </nav>
  </section>;
}
