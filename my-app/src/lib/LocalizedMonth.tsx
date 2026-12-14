import { cloneElement } from 'react'
import MonthView from 'react-big-calendar/lib/Month'

const Month = typeof MonthView === 'function' ? MonthView : (MonthView as { default: typeof MonthView }).default

// Keep the library's layout, refs and navigation; localize its hardcoded label.
export default class LocalizedMonth extends Month {
  render() {
    return cloneElement(super.render(), { 'aria-label': 'Calendário mensal' })
  }
}
