import assistantIcon from '../assets/platforms-code/ai-beautify-stroke.svg'
import activitySpark from '../assets/activity-spark.svg'
import editIcon from '../assets/platforms-code/pencil-edit-01-stroke.svg'
import deleteIcon from '../assets/platforms-code/delete-02-stroke.svg'
import clockIcon from '../assets/platforms-code/clock-01-stroke.svg'
import upIcon from '../assets/platforms-code/arrow-up-01-stroke.svg'
import externalIcon from '../assets/platforms-code/arrow-up-right-01-stroke.svg'
import successIcon from '../assets/platforms-code/checkmark-circle-02-stroke.svg'
import errorIcon from '../assets/platforms-code/alert-circle-stroke.svg'
import warningIcon from '../assets/platforms-code/alert-02-stroke.svg'
import informationIcon from '../assets/platforms-code/information-circle-stroke.svg'
import dashboardSquare01Stroke from '../assets/platforms-code/dashboard-square-01-stroke.svg'
import chartBarLineStroke from '../assets/platforms-code/chart-bar-line-stroke.svg'
import audit01Stroke from '../assets/platforms-code/audit-01-stroke.svg'
import file02Stroke from '../assets/platforms-code/file-02-stroke.svg'
import database01Stroke from '../assets/platforms-code/database-01-stroke.svg'
import arrowLeft01Stroke from '../assets/platforms-code/arrow-left-01-stroke.svg'
import arrowRight01Stroke from '../assets/platforms-code/arrow-right-01-stroke.svg'
import arrowDown01Stroke from '../assets/platforms-code/arrow-down-01-stroke.svg'
import cancel01Stroke from '../assets/platforms-code/cancel-01-stroke.svg'
import menu01Stroke from '../assets/platforms-code/menu-01-stroke.svg'
import sun01Stroke from '../assets/platforms-code/sun-01-stroke.svg'
import moon02Stroke from '../assets/platforms-code/moon-02-stroke.svg'
import languageCircleStroke from '../assets/platforms-code/language-circle-stroke.svg'
import logout01Stroke from '../assets/platforms-code/logout-01-stroke.svg'
import settings01Stroke from '../assets/platforms-code/settings-01-stroke.svg'
import search01Stroke from '../assets/platforms-code/search-01-stroke.svg'
import wallet01Stroke from '../assets/platforms-code/wallet-01-stroke.svg'
import building03Stroke from '../assets/platforms-code/building-03-stroke.svg'
import moneyReceive01Stroke from '../assets/platforms-code/money-receive-01-stroke.svg'
import folderAddStroke from '../assets/platforms-code/folder-add-stroke.svg'
import home01Stroke from '../assets/platforms-code/home-01-stroke.svg'
import exchange01Stroke from '../assets/platforms-code/exchange-01-stroke.svg'
import chartIncreaseStroke from '../assets/platforms-code/chart-increase-stroke.svg'
import filterHorizontalStroke from '../assets/platforms-code/filter-horizontal-stroke.svg'

// Official Platforms Code glyphs, with a fixed 24px drawing box. A CSS mask
// preserves their original geometry and lets the icon inherit accessible ink.
const icons = {
  activitySpark,
  edit:editIcon, delete:deleteIcon, clock:clockIcon,
  information: informationIcon, warning: warningIcon, error: errorIcon, success: successIcon, external: externalIcon, up: upIcon, assistant: assistantIcon,
  grid: dashboardSquare01Stroke, overview: chartBarLineStroke, planning: chartBarLineStroke,
  review: audit01Stroke, spending: audit01Stroke, report: file02Stroke, accounting: file02Stroke,
  data: database01Stroke, arrow: arrowLeft01Stroke, next: arrowRight01Stroke,
  down: arrowDown01Stroke, close: cancel01Stroke, menu: menu01Stroke,
  sun: sun01Stroke, moon: moon02Stroke, language: languageCircleStroke,
  logout: logout01Stroke, settings: settings01Stroke, 'financial-settings': settings01Stroke, search: search01Stroke,
  revenue: moneyReceive01Stroke, assets: building03Stroke, wallet: wallet01Stroke,
  position: chartBarLineStroke, 'budget-forecasts': chartIncreaseStroke,
  allocation: filterHorizontalStroke, 'new-requests': folderAddStroke,
  housing: home01Stroke, execution: chartBarLineStroke, transfers: exchange01Stroke,
  closeReview: audit01Stroke, reconciliation: audit01Stroke, compliance: audit01Stroke,
  statements: file02Stroke, 'supporting-summaries': file02Stroke,
}

export default function SystemIcon({name='grid', className='', size=24}) {
  const source = icons[name] || icons.report
  return <span aria-hidden="true" className={'system-icon '+className}
    style={{width:size,height:size,WebkitMaskImage:`url("${source}")`,maskImage:`url("${source}")`}}/>
}
