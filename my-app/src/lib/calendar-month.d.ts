declare module 'react-big-calendar/lib/Month' {
  import { Component } from 'react'
  import type { HTMLAttributes, ReactElement } from 'react'
  import type { ViewProps, ViewStatic } from 'react-big-calendar'

  export default class MonthView extends Component<ViewProps> {
    static navigate: ViewStatic['navigate']
    static title: ViewStatic['title']
    render(): ReactElement<HTMLAttributes<HTMLDivElement>>
  }
}
