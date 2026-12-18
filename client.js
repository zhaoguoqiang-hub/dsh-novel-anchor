/* 锚点 · DSH 客户端插件（从 0 重写）
 * 依赖宿主注入的 React；不打包、不引第三方依赖。
 * 只做一条链：登录 → 作品 → 章节 → 保存 / 审这一章；以及公开设定包开书。
 */
window.__ModuleLoader__.load({
  id: 'dsh-novel-anchor',
  factory: (require) => {
    const module = { exports: {} }
    const React = require('react')
    const { useEffect, useRef, useState } = React
    const h = React.createElement

    const ORIGIN = (() => {
      if (typeof window === 'undefined') return 'http://127.0.0.1:3000'
      const configured = window.__ANCHOR_ORIGIN__ || window.__AEOCC_ORIGIN__
      if (configured) return String(configured).replace(/\/+$/, '')
      if (window.location.protocol === 'http:' || window.location.protocol === 'https:') {
        return `${window.location.protocol}//${window.location.hostname}:3000`
      }
      return 'http://127.0.0.1:3000'
    })()

    const siteUrl = (path) => `${ORIGIN}${path}`

    const SESSION_KEY = 'anchor.session'
    function readSession() {
      try {
        return typeof localStorage === 'undefined' ? '' : localStorage.getItem(SESSION_KEY) || ''
      } catch {
        return ''
      }
    }
    let sessionToken = readSession()
    function setSession(token) {
      sessionToken = String(token || '')
      try {
        if (typeof localStorage === 'undefined') return
        if (sessionToken) localStorage.setItem(SESSION_KEY, sessionToken)
        else localStorage.removeItem(SESSION_KEY)
      } catch {
        /* memory-only fallback */
      }
    }

    async function api(path, options = {}) {
      const headers = {
        accept: 'application/json',
        ...(options.body ? { 'content-type': 'application/json' } : {}),
      }
      if (sessionToken) headers['x-aeocc-session'] = sessionToken
      if (path === 'auth/verify') headers['x-aeocc-plugin'] = '1'
      const res = await fetch(`/anchor-panel/api/${path}`, {
        method: options.method || 'GET',
        headers,
        body: options.body,
      })
      const data = await res.json().catch(() => null)
      if (res.status === 502 || data?.error === 'upstream_unreachable') {
        const error = new Error('锚点 Web 服务没有启动。请先在终端运行 npm start，再点刷新。')
        error.code = 'site_offline'
        throw error
      }
      if (res.status === 401) {
        setSession('')
        const error = new Error((data && data.message) || '需要登录锚点站点')
        error.code = 'login'
        throw error
      }
      if (!res.ok) {
        const error = new Error((data && data.message) || `请求失败（${res.status}）`)
        error.code = (data && data.error) || 'http'
        throw error
      }
      return data
    }

    function copyText(text) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).catch(() => window.prompt('复制登录地址', text))
          return
        }
      } catch {
        /* fall through */
      }
      try {
        const el = document.createElement('textarea')
        el.value = text
        document.body.appendChild(el)
        el.select()
        document.execCommand('copy')
        document.body.removeChild(el)
      } catch {
        window.prompt('复制登录地址', text)
      }
    }

    const T = {
      serif: '"Songti SC", "STSong", "Source Han Serif SC", "Noto Serif SC", "SimSun", Georgia, serif',
      sans: '-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif',
      line: 'rgba(127,127,127,.18)',
      lineStrong: 'rgba(127,127,127,.3)',
    }

    const LOGO_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#17201f"/><path d="M32 15v30M22 24h20M22 24l-6 10a8 8 0 0 0 12 6M42 24l6 10a8 8 0 0 1-12 6M24 50h16" fill="none" stroke="#f7f8f6" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/><circle cx="32" cy="15" r="3" fill="#c47a4a"/></svg>'
    const LOGO_SRC = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(LOGO_SVG)}`

    function AnchorLogo({ size = 30, style = {} }) {
      return h('img', {
        src: LOGO_SRC,
        width: size,
        height: size,
        alt: '',
        'aria-hidden': 'true',
        style: { display: 'block', flex: 'none', width: size, height: size, borderRadius: Math.round(size * 0.26), ...style },
      })
    }

    const S = {
      wrap: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: '70vh', color: 'inherit', background: 'transparent', fontFamily: T.sans, fontSize: 15, lineHeight: 1.85 },
      bar: {
        display: 'flex', alignItems: 'center', gap: 8, padding: '10px 16px',
        borderBottom: `1px solid ${T.line}`, background: 'transparent', flex: '0 0 auto',
        font: `13px/1.5 ${T.sans}`,
      },
      tab: { border: 0, background: 'transparent', color: 'inherit', opacity: 0.78, padding: '6px 0', borderRadius: 0, cursor: 'pointer', font: 'inherit' },
      tabOn: { color: 'inherit', opacity: 1, fontWeight: 600, textDecoration: 'underline', textUnderlineOffset: 3 },
      body: { flex: '1 1 auto', minHeight: 0, paddingTop: 18, overflow: 'auto', background: 'transparent', font: `14px/1.75 ${T.sans}` },
      row: {
        display: 'block', width: '100%', padding: '12px 18px', border: '0',
        borderBottom: `1px solid ${T.line}`, textDecoration: 'none',
        color: 'inherit', cursor: 'pointer', background: 'transparent', textAlign: 'left', font: 'inherit',
      },
      title: { fontWeight: 600 },
      meta: { color: 'currentColor', opacity: 0.62, fontSize: 12, marginTop: 3 },
      empty: { padding: 36, textAlign: 'center', color: 'currentColor', opacity: 0.62, fontSize: 13 },
      actions: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', marginTop: 12 },
      btn: {
        display: 'inline-block', border: '1px solid currentColor', background: 'rgba(127,127,127,.14)',
        color: 'inherit', padding: '6px 12px 5px', borderRadius: 2, cursor: 'pointer',
        textDecoration: 'none', font: 'inherit', fontSize: 12.5, fontWeight: 500, letterSpacing: '.02em',
      },
      ghost: { border: `1px solid ${T.lineStrong}`, background: 'transparent', color: 'inherit', padding: '6px 10px', borderRadius: 2, cursor: 'pointer', font: 'inherit', fontSize: 12.5 },
      small: { color: 'inherit', opacity: 0.8, fontSize: 12, textDecoration: 'underline', textUnderlineOffset: 3, cursor: 'pointer' },
      workRow: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
      open: { color: 'currentColor', opacity: 0.62, fontSize: 12, whiteSpace: 'nowrap' },
      hint: { marginTop: 6, fontSize: 11.5, color: 'currentColor', opacity: 0.62 },
      url: { marginTop: 8, fontSize: 11.5, wordBreak: 'break-all', color: 'currentColor', opacity: 0.62 },
      notice: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '8px 16px', borderBottom: `1px solid ${T.line}`, fontSize: 12 },
      input: { width: '100%', boxSizing: 'border-box', padding: '8px 10px', border: `1px solid ${T.line}`, borderRadius: 2, background: 'transparent', color: 'inherit', font: `13.5px/1.6 ${T.sans}` },
      textarea: { width: '100%', boxSizing: 'border-box', minHeight: 160, padding: '9px 10px', border: `1px solid ${T.line}`, borderRadius: 2, background: 'transparent', color: 'inherit', font: `13.5px/1.75 ${T.sans}`, resize: 'vertical' },
      manuscript: { width: '100%', boxSizing: 'border-box', minHeight: 420, padding: '20px 22px', border: `1px solid ${T.line}`, borderRadius: 2, background: 'transparent', color: 'inherit', font: `16px/1.95 ${T.serif}`, resize: 'vertical' },
      section: { padding: '14px 18px 6px' },
      heading: { margin: '0 0 10px', fontFamily: T.serif, fontSize: 20, fontWeight: 500, lineHeight: 1.35 },
      chapter: { display: 'flex', justifyContent: 'space-between', gap: 8, width: '100%', padding: '8px 12px', border: 0, borderLeft: '2px solid transparent', borderBottom: `1px solid ${T.line}`, background: 'transparent', color: 'inherit', cursor: 'pointer', textAlign: 'left', font: 'inherit', fontSize: 13 },
      chapterOn: { borderLeftColor: 'currentColor', background: 'rgba(127,127,127,.10)' },
      finding: { borderLeft: '3px solid rgba(127,127,127,.5)', padding: '8px 0 8px 10px', marginTop: 8 },
      quote: { margin: '6px 0 0', padding: '6px 8px', background: 'rgba(127,127,127,.08)', fontSize: 12 },
      workHead: { padding: '16px 18px 12px', borderBottom: `1px solid ${T.line}`, background: 'transparent' },
      workStats: { display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 4, color: 'currentColor', opacity: 0.62, fontSize: 11.5 },
      workTabs: { display: 'flex', gap: 24, padding: '0 18px', borderBottom: `1px solid ${T.line}`, overflowX: 'auto', background: 'transparent' },
      workTab: { border: 0, borderBottom: '2px solid transparent', background: 'transparent', color: 'inherit', opacity: 0.72, padding: '10px 0 9px', borderRadius: 0, cursor: 'pointer', font: 'inherit', fontSize: 13.5, whiteSpace: 'nowrap', marginBottom: -1 },
      workTabOn: { color: 'inherit', opacity: 1, background: 'transparent', borderBottomColor: 'currentColor' },
      split: { display: 'grid', gridTemplateColumns: '240px minmax(0, 1fr)', minHeight: 420 },
      listCol: { borderRight: `1px solid ${T.line}`, minWidth: 0, maxHeight: '68vh', overflow: 'auto', background: 'transparent', padding: '8px 6px' },
      mainCol: { minWidth: 0, padding: '28px 26px 64px' },
      listHead: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '8px 10px', borderBottom: `1px solid ${T.line}` },
      editorGrid: { display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 300px', gap: 18, alignItems: 'start' },
      card: { border: `1px solid ${T.line}`, borderRadius: 2, padding: '14px 16px', marginTop: 12, background: 'rgba(127,127,127,.025)' },
      cardHead: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
      cardTitle: { fontFamily: T.serif, fontWeight: 500, fontSize: 15 },
      cardMeta: { color: 'currentColor', opacity: 0.62, fontSize: 11.5 },
      chip: { display: 'inline-block', padding: '1px 6px', borderRadius: 2, border: `1px solid ${T.line}`, fontSize: 11, marginRight: 4, marginTop: 4, color: 'inherit', opacity: 0.85 },
      dangerChip: { borderColor: 'currentColor', fontWeight: 600 },
      constraint: { borderLeft: '3px solid rgba(127,127,127,.5)', padding: '5px 0 5px 9px', marginTop: 7, fontSize: 12 },
      preview: { font: `17px/2 ${T.serif}`, padding: '32px 28px', minHeight: 240, background: 'transparent', border: `1px solid ${T.line}`, borderRadius: 2 },
      toolbar: { display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginTop: 10 },
      tabular: { width: '100%', borderCollapse: 'collapse', fontSize: 12 },
      tabularCell: { padding: '7px 6px', borderBottom: `1px solid ${T.line}`, textAlign: 'left', verticalAlign: 'top' },
      emptyCard: { padding: '24px 18px', color: 'currentColor', opacity: 0.62, fontSize: 12.5 },
      briefGrid: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, marginTop: 10 },
      briefWide: { gridColumn: '1 / -1' },
      rangeBar: { height: 5, borderRadius: 2, background: T.line, overflow: 'hidden', marginTop: 5 },
      rangeFill: { height: '100%', borderRadius: 2, background: 'rgba(127,127,127,.7)' },
    }

    const SEVERITY = { hard: '硬冲突', suspicious: '疑似', hint: '提示' }

    function Icon(props) {
      const size = (props && props.size) || 18
      const active = Boolean(props && props.active)
      return h(
        'svg',
        {
          width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
          strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': 'true',
          style: { display: 'block', opacity: active ? 1 : 0.72 },
        },
        h('circle', { cx: 12, cy: 5, r: 2.2 }),
        h('path', { d: 'M12 7.2V20' }),
        h('path', { d: 'M5 12a7 7 0 0 0 14 0' }),
      )
    }

    const NAV_GROUPS = [
      { heading: '', items: [{ key: 'home', label: '首页', icon: 'home' }] },
      {
        heading: '逛逛',
        items: [
          { key: 'genres', label: '题材馆', icon: 'genres' },
          { key: 'cards', label: '素材卡', icon: 'cards' },
        ],
      },
      {
        heading: '设定',
        items: [
          { key: 'set:题材', label: '题材', icon: 'tag' },
          { key: 'set:世界', label: '世界', icon: 'globe' },
          { key: 'set:人物', label: '人物', icon: 'users' },
          { key: 'set:写法', label: '写法', icon: 'pen' },
        ],
      },
      {
        heading: '我的',
        items: [
          { key: 'works', label: '我的作品', icon: 'book' },
          { key: 'materials', label: '我的素材', icon: 'archive' },
          { key: 'clips', label: '我的收藏', icon: 'bookmark' },
        ],
      },
      {
        heading: '更多',
        items: [
          { key: 'about', label: '关于', icon: 'info' },
          { key: 'settings', label: '设置', icon: 'settings' },
        ],
      },
    ]

    const NAV_SHAPES = {
      home: [['path', { d: 'M2.5 7.5L8 3l5.5 4.5V14h-4v-3.5h-3V14h-4z' }]],
      genres: [
        ['path', { d: 'M2.5 3.5h4.5c.7 0 1 .3 1 .9v7.8c0-.6-.3-.9-1-.9H2.5z' }],
        ['path', { d: 'M13.5 3.5H9c-.7 0-1 .3-1 .9v7.8c0-.6.3-.9 1-.9h4.5z' }],
      ],
      cards: [
        ['path', { d: 'M8 2.5l5.5 3L8 8.5 2.5 5.5z' }],
        ['path', { d: 'M2.5 8l5.5 3 5.5-3' }],
        ['path', { d: 'M2.5 10.5l5.5 3 5.5-3' }],
      ],
      search: [
        ['circle', { cx: 7, cy: 7, r: 4.2 }],
        ['path', { d: 'M10.1 10.1L13.5 13.5' }],
      ],
      me: [
        ['circle', { cx: 8, cy: 5.5, r: 2.5 }],
        ['path', { d: 'M3.5 13.5c.7-2.2 2.2-3.5 4.5-3.5s3.8 1.3 4.5 3.5' }],
      ],
      tag: [
        ['path', { d: 'M2.5 3h5l6 6-4.5 4.5-6-6z' }],
        ['circle', { cx: 5, cy: 5, r: 1 }],
      ],
      globe: [
        ['circle', { cx: 8, cy: 8, r: 5.5 }],
        ['path', { d: 'M2.5 8h11M8 2.5c1.4 1.5 2.1 3.3 2.1 5.5S9.4 12 8 13.5C6.6 12 5.9 10.2 5.9 8S6.6 4 8 2.5z' }],
      ],
      users: [
        ['circle', { cx: 6, cy: 6, r: 2 }],
        ['circle', { cx: 11.5, cy: 6.5, r: 1.6 }],
        ['path', { d: 'M2.5 13.5c.5-2 1.8-3.1 3.5-3.1s3 1.1 3.5 3.1M9.5 13.5c.3-1.5 1.2-2.4 2.5-2.4 1.2 0 2 .8 2.4 2.4' }],
      ],
      pen: [
        ['path', { d: 'M3 13l.5-3L10.8 2.7l2.5 2.5L6 12.5z' }],
        ['path', { d: 'M9.5 4l2.5 2.5' }],
      ],
      book: [['path', { d: 'M3 3.5h3.5c.8 0 1.2.4 1.5 1 .3-.6.7-1 1.5-1H13v9H9.5c-.8 0-1.2.4-1.5 1-.3-.6-.7-1-1.5-1H3z' }]],
      archive: [
        ['path', { d: 'M2.5 5.5h11v8h-11z' }],
        ['path', { d: 'M2 3h12v2.5H2zM6.5 8h3' }],
      ],
      bookmark: [['path', { d: 'M4 2.5h8v11l-4-2.5-4 2.5z' }]],
      agent: [
        ['rect', { x: 2.5, y: 3.5, width: 11, height: 8, rx: 1 }],
        ['path', { d: 'M5 13.5h6M8 11.5v2M5 6.5l1.8 1.5L5 9.5M8.5 9.5H11' }],
      ],
      info: [
        ['circle', { cx: 8, cy: 8, r: 5.5 }],
        ['path', { d: 'M8 7.2v4M8 4.8v.2' }],
      ],
      history: [
        ['path', { d: 'M3 8a5 5 0 1 0 1.5-3.6' }],
        ['path', { d: 'M3 2.8v2.4h2.4M8 5.5v3l2 1.2' }],
      ],
      settings: [
        ['path', { d: 'M3 5h10M3 8h10M3 11h10' }],
        ['circle', { cx: 6, cy: 5, r: 1.2 }],
        ['circle', { cx: 10, cy: 8, r: 1.2 }],
        ['circle', { cx: 7, cy: 11, r: 1.2 }],
      ],
    }

    function NavIcon({ name }) {
      return h(
        'svg',
        {
          width: 15,
          height: 15,
          viewBox: '0 0 16 16',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.5,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
          style: { flex: 'none', opacity: 0.72, display: 'block' },
        },
        (NAV_SHAPES[name] || []).map(([tag, props], index) => h(tag, { key: index, ...props })),
      )
    }

    const P = {
      page: { padding: '24px 26px 64px', width: '100%', boxSizing: 'border-box' },
      head: { marginBottom: 18 },
      kicker: { margin: '0 0 8px', color: 'currentColor', opacity: 0.52, fontSize: 11, letterSpacing: '.1em', textTransform: 'uppercase' },
      title: { margin: '0 0 8px', fontFamily: T.serif, fontSize: 28, fontWeight: 500, lineHeight: 1.32 },
      desc: { margin: 0, maxWidth: 720, color: 'currentColor', opacity: 0.64, fontSize: 13.5, lineHeight: 1.75 },
      heroActions: { display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 14 },
      stats: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginTop: 18 },
      stat: { border: `1px solid ${T.line}`, borderRadius: 2, padding: '12px 14px', minWidth: 0 },
      statN: { fontFamily: T.serif, fontSize: 23, lineHeight: 1.2 },
      statL: { marginTop: 3, color: 'currentColor', opacity: 0.55, fontSize: 11.5 },
      pills: { display: 'flex', flexWrap: 'wrap', gap: 6, margin: '12px 0 16px' },
      pill: { border: `1px solid ${T.line}`, background: 'transparent', color: 'inherit', padding: '4px 9px', borderRadius: 999, cursor: 'pointer', font: 'inherit', fontSize: 12 },
      pillOn: { borderColor: 'currentColor', background: 'rgba(127,127,127,.10)', fontWeight: 600 },
      grid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))', gap: 12 },
      topic: {
        width: '100%', marginTop: 0, padding: '7px 0 8px', textAlign: 'left',
        border: 0, borderRadius: 0, background: 'transparent',
        color: 'inherit', cursor: 'pointer', font: 'inherit',
      },
      topicTitle: { display: 'block' },
      searchRow: { display: 'flex', gap: 8, margin: '12px 0 16px', maxWidth: 560 },
      navSearch: { width: '100%', boxSizing: 'border-box', padding: '6px 8px', border: `1px solid ${T.line}`, borderRadius: 2, background: 'transparent', color: 'inherit', font: `12.5px/1.5 ${T.sans}` },
      sectionTitle: { margin: '26px 0 10px', fontFamily: T.serif, fontSize: 19, fontWeight: 500 },
    }

    const PLUGIN_CSS = `
      .anchor-plugin-shell { display: grid; grid-template-columns: 176px minmax(0, 1fr); height: 100%; min-height: 70vh; }
      .anchor-plugin-nav { border-right: 1px solid ${T.line}; padding: 20px 8px 12px; overflow: auto; min-height: 0; }
      .anchor-plugin-navlink { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 9px; border: 0; border-left: 2px solid transparent; background: transparent; color: inherit; opacity: .72; cursor: pointer; text-align: left; font: inherit; font-size: 13px; border-radius: 2px; }
      .anchor-plugin-navlink:hover { background: rgba(127,127,127,.07); opacity: 1; }
      .anchor-plugin-navlink.is-on { opacity: 1; font-weight: 600; border-left-color: currentColor; background: rgba(127,127,127,.10); }
      .anchor-plugin-main { min-width: 0; display: flex; flex-direction: column; height: 100%; min-height: 0; }
      .anchor-plugin-card { transition: border-color .15s, background-color .15s; }
      .anchor-plugin-card:hover { border-color: ${T.lineStrong}; background: rgba(127,127,127,.035); }
      .anchor-plugin-card:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
      .anchor-group-tabs { display: flex; gap: 20px; margin: 14px 0 18px; overflow-x: auto; border-bottom: 1px solid ${T.line}; scrollbar-width: thin; }
      .anchor-group-tab { flex: none; border: 0; border-bottom: 2px solid transparent; background: transparent; color: inherit; opacity: .66; padding: 8px 0 7px; font: inherit; font-size: 13px; white-space: nowrap; cursor: pointer; }
      .anchor-group-tab span { margin-left: 4px; font-size: 11px; opacity: .62; }
      .anchor-group-tab:hover { opacity: 1; }
      .anchor-group-tab.is-on { opacity: 1; font-weight: 600; border-bottom-color: currentColor; }
      .anchor-category-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 32px; align-items: start; }
      .anchor-category-grid > section { min-width: 0; }
      .anchor-topic-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 26px; margin-top: 10px; padding-top: 11px; border-top: 1px dotted ${T.line}; }
      .anchor-topic-item { border: 0 !important; border-radius: 0 !important; background: transparent !important; }
      .anchor-topic-item:hover { background: transparent !important; }
      .anchor-topic-item:hover b { text-decoration: underline; text-underline-offset: 3px; }
      .anchor-topic-summary {
        display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical;
        overflow: hidden; margin-top: 3px; font-size: 11.5px; line-height: 1.55; opacity: .62;
      }
      .anchor-category-summary {
        display: -webkit-box; -webkit-line-clamp: 1; -webkit-box-orient: vertical;
        overflow: hidden; margin: 6px 0 0; font-size: 12.5px; line-height: 1.55; opacity: .72;
      }
      @media (max-width: 1100px) {
        .anchor-category-grid { grid-template-columns: 1fr; }
      }
      @media (max-width: 720px) {
        .anchor-plugin-shell { grid-template-columns: 1fr; }
        .anchor-plugin-nav { display: flex; flex-wrap: wrap; gap: 6px; border-right: 0; border-bottom: 1px solid ${T.line}; max-height: 158px; }
        .anchor-plugin-navgroup { display: flex; align-items: center; flex-wrap: wrap; gap: 4px; margin: 0; }
        .anchor-plugin-navhead { display: none; }
        .anchor-plugin-navlink { width: auto; border-left: 0; border-bottom: 2px solid transparent; }
        .anchor-plugin-navlink.is-on { border-left: 0; border-bottom-color: currentColor; }
        .anchor-topic-grid { grid-template-columns: 1fr; }
      }
    `

    function Link({ path, children, style, onClick }) {
      return h(
        'a',
        { href: siteUrl(path), target: '_blank', rel: 'noreferrer', style: style || S.btn, onClick },
        children,
      )
    }

    function clickableCardProps({ onClick, label, style }) {
      const props = { style: { ...S.card, ...(onClick ? { cursor: 'pointer' } : {}), ...style } }
      if (!onClick) return props
      return {
        ...props,
        className: 'anchor-plugin-card',
        role: 'button',
        tabIndex: 0,
        'aria-label': label,
        onClick,
        onKeyDown: (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return
          event.preventDefault()
          onClick(event)
        },
      }
    }

    function LoginForm({ onSuccess }) {
      const [email, setEmail] = useState('')
      const [code, setCode] = useState('')
      const [step, setStep] = useState('email')
      const [devCode, setDevCode] = useState('')
      const [busy, setBusy] = useState('')
      const [message, setMessage] = useState('')

      const send = async () => {
        if (busy) return
        if (!email.trim()) {
          setMessage('先填邮箱')
          return
        }
        setBusy('send')
        setMessage('')
        try {
          const out = await api('auth/code', { method: 'POST', body: JSON.stringify({ email: email.trim() }) })
          setStep('code')
          setDevCode(out.devCode || '')
          setMessage(out.channel === 'console' ? '验证码已发到站点服务端控制台' : '验证码已发出')
        } catch (error) {
          setMessage(error.message)
        } finally {
          setBusy('')
        }
      }

      const verify = async () => {
        if (busy) return
        if (!/^\d{6}$/.test(code)) {
          setMessage('验证码是 6 位数字')
          return
        }
        setBusy('verify')
        setMessage('')
        try {
          const out = await api('auth/verify', { method: 'POST', body: JSON.stringify({ email: email.trim(), code }) })
          if (out.sessionToken) {
            setSession(out.sessionToken)
            setMessage('登录成功')
            if (onSuccess) onSuccess()
          } else {
            setMessage('登录成功，但宿主没有返回会话令牌；请重启 DSH 后再试')
          }
        } catch (error) {
          setMessage(error.message)
        } finally {
          setBusy('')
        }
      }

      return h(
        'div',
        { style: { maxWidth: 360, margin: '0 auto', textAlign: 'left' } },
        h('label', { style: S.hint }, '邮箱'),
        h('input', {
          style: S.input,
          type: 'email',
          value: email,
          placeholder: 'you@example.com',
          disabled: step === 'code',
          onChange: (e) => setEmail(e.target.value),
        }),
        step === 'email'
          ? h(
              'div',
              { style: S.actions },
              h('button', { type: 'button', style: S.btn, disabled: busy === 'send', onClick: send }, busy === 'send' ? '发送中…' : '发验证码'),
            )
          : h(
              'div',
              null,
              h('label', { style: { ...S.hint, display: 'block', marginTop: 8 } }, '验证码'),
              h('input', {
                style: S.input,
                inputMode: 'numeric',
                maxLength: 6,
                value: code,
                placeholder: '6 位数字',
                onChange: (e) => setCode(e.target.value),
              }),
              devCode ? h('p', { style: S.hint }, `开发模式验证码：${devCode}`) : null,
              h(
                'div',
                { style: S.actions },
                h('button', { type: 'button', style: S.btn, disabled: busy === 'verify', onClick: verify }, busy === 'verify' ? '登录中…' : '登录'),
                h(
                  'button',
                  {
                    type: 'button',
                    style: S.ghost,
                    onClick: () => {
                      setStep('email')
                      setCode('')
                      setDevCode('')
                      setMessage('')
                    },
                  },
                  '换邮箱',
                ),
              ),
            ),
        message ? h('p', { style: S.hint }, message) : null,
      )
    }

    function Login({ onRetry, note }) {
      const url = siteUrl('/login')
      return h(
        'div',
        { style: S.empty },
        h('p', null, note || '还没登录锚点站点。可以直接在面板里用邮箱验证码登录。'),
        h(LoginForm, { onSuccess: onRetry }),
        h('p', { style: { ...S.hint, marginTop: 14 } }, '或在新窗口登录：'),
        h(
          'div',
          { style: S.actions },
          h(Link, { path: '/login', onClick: () => copyText(url) }, '去登录'),
          h('button', { type: 'button', style: S.ghost, onClick: () => copyText(url) }, '复制登录地址'),
          onRetry ? h('button', { type: 'button', style: S.ghost, onClick: onRetry }, '登录后刷新') : null,
        ),
        h('p', { style: S.url }, url),
      )
    }

    function Findings({ items }) {
      if (!items || !items.length) return h('p', { style: S.hint }, '这一章没有查出问题。')
      return h(
        'div',
        null,
        items.map((f, index) =>
          h(
            'div',
            { key: f.id || index, style: S.finding },
            h('div', null, h('b', null, SEVERITY[f.severity] || '提示'), ' ', f.claim || ''),
            f.evidence && f.evidence.quote
              ? h('blockquote', { style: S.quote }, `…${f.evidence.quote}…`)
              : null,
            f.evidence && f.evidence.settingId
              ? h(Link, { path: `/card/${encodeURIComponent(f.evidence.settingId)}`, style: S.small }, '设定原文')
              : null,
          ),
        ),
      )
    }

    const countWords = (body) => {
      const text = String(body || '')
      const cjk = (text.match(/[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]/g) || []).length
      const words = (text.match(/[A-Za-z0-9]+/g) || []).length
      return cjk + words
    }
    const paragraphs = (text) =>
      String(text || '')
        .split(/\n{2,}/)
        .map((part) => part.trim())
        .filter(Boolean)
    const formatNovelBody = (text) =>
      String(text || '')
        .replace(/\r\n?/g, '\n')
        .split('\n')
        .map((line) => line.replace(/^[\s\u3000]+|[\s\u3000]+$/g, '').replace(/[ \t\u3000]+/g, ' '))
        .filter(Boolean)
        .join('\n\n')
    const fmtNum = (n) => Number(n || 0).toLocaleString('zh-CN')
    const cnNum = (n) => {
      const value = Number(n)
      const digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九']
      if (!Number.isFinite(value) || value <= 0) return String(n || '')
      if (value < 10) return digits[value]
      if (value < 20) return `十${value % 10 ? digits[value % 10] : ''}`
      if (value < 100) return `${digits[Math.floor(value / 10)]}十${value % 10 ? digits[value % 10] : ''}`
      return String(value)
    }
    const briefRange = (brief, work) => ({
      min: Number(work?.chapterWordsMin) || Number(brief?.targetWordsMin) || 2000,
      max: Number(work?.chapterWordsMax) || Number(brief?.targetWordsMax) || 3000,
    })
    const briefMissing = (brief) => {
      const missing = []
      if (!String(brief?.outline || '').trim()) missing.push('本章大纲')
      if (!String(brief?.goal || '').trim()) missing.push('本章目标')
      if (!String(brief?.summary || '').trim()) missing.push('本章摘要')
      if (!(brief?.scenes || []).length) missing.push('分场大纲')
      if (!(brief?.requiredSettingIds || []).length) missing.push('必引设定')
      return missing
    }
    const normalizeUiScenes = (scenes) =>
      (scenes || []).map((scene) => ({
        title: scene?.title || '',
        pov: scene?.pov || '',
        place: scene?.place || '',
        goal: scene?.goal || scene?.purpose || '',
        obstacle: scene?.obstacle || '',
        turn: scene?.turn || '',
        reveal: scene?.reveal || '',
        function: scene?.function || '',
        weight: scene?.weight || scene?.detail || '',
        exit: scene?.exit || '',
      }))
    const blankScene = () => ({
      title: '',
      pov: '',
      place: '',
      goal: '',
      obstacle: '',
      turn: '',
      reveal: '',
      function: '',
      weight: '',
      exit: '',
    })
    const sceneHasContent = (scene) =>
      ['title', 'goal', 'obstacle', 'turn', 'reveal', 'exit'].some((key) =>
        String(scene?.[key] || '').trim(),
      )
    const sceneBudget = (scenes) =>
      (scenes || []).reduce((sum, scene) => {
        const match = String(scene?.weight || '').match(/(\d{2,5})/)
        return sum + (match ? Number(match[1]) : 0)
      }, 0)
    const charClause = (value) => String(value || '').trim().replace(/[。；;]+$/, '')
    const charJoin = (...parts) => parts.map(charClause).filter(Boolean).join('；')
    const charFear = (value) => {
      const text = charClause(value)
      if (!text) return ''
      return /^怕|^最怕/.test(text) ? text : `最怕${text}`
    }
    const charBelief = (value) => {
      const text = charClause(value)
      if (!text) return ''
      return /^相信|^信/.test(text) ? text : `相信${text}`
    }

    function ChapterStatus({ chapter }) {
      if (!chapter) return null
      if (chapter.hardFindings) return h('span', { style: { ...S.chip, ...S.dangerChip } }, `硬冲突 ${chapter.hardFindings}`)
      if (chapter.needsReview) return h('span', { style: S.chip }, '待审')
      if (chapter.stale) return h('span', { style: S.chip }, '结论过期')
      if (chapter.findings) return h('span', { style: S.chip }, `${chapter.findings} 条结论`)
      return h('span', { style: S.chip }, '已审')
    }

    function BeatPanel({ chapter, beat, volume, settings, busy, onSave }) {
      const [editing, setEditing] = useState(false)
      const [goal, setGoal] = useState('')
      const [summary, setSummary] = useState('')
      useEffect(() => {
        setGoal(beat?.goal || '')
        setSummary(beat?.summary || '')
        setEditing(false)
      }, [chapter?.id, beat?.id, beat?.goal, beat?.summary])

      if (!chapter) return null
      const linked = beat && beat.id
      const settingById = new Map(settings.map((item) => [item.settingId, item]))
      const refs = (beat?.settingIds || []).map((id) => settingById.get(id)).filter(Boolean)
      return h(
        'div',
        { style: S.card },
        h(
          'div',
          { style: S.cardHead },
          h('div', { style: S.cardTitle }, linked ? '本章大纲' : '本章大纲 · 还没补'),
          linked
            ? h('span', { style: S.cardMeta }, volume?.title || `第 ${beat.chapterNo} 章细纲`)
            : h(
                'button',
                { type: 'button', style: S.ghost, onClick: () => setEditing((v) => !v) },
                editing ? '收起' : '补细纲',
              ),
        ),
        linked && !editing
          ? h(
              'div',
              null,
              h('p', { style: { ...S.cardMeta, marginTop: 6 } }, beat.goal || '这一章还没有写「要办成什么」。'),
              beat.summary ? h('p', { style: { margin: '6px 0 0', fontSize: 12 } }, beat.summary) : null,
              refs.length
                ? h(
                    'div',
                    { style: { marginTop: 6 } },
                    h('div', { style: S.cardMeta }, '本章指定设定'),
                    refs.map((item) => h('span', { key: item.id, style: S.chip }, item.title)),
                  )
                : null,
              h(
                'button',
                { type: 'button', style: { ...S.ghost, marginTop: 8 }, onClick: () => setEditing(true) },
                '改细纲',
              ),
            )
          : null,
        editing
          ? h(
              'div',
              { style: { marginTop: 8 } },
              h('label', { style: S.cardMeta }, '这一章要办成什么'),
              h('textarea', {
                style: { ...S.textarea, minHeight: 58, marginTop: 4 },
                value: goal,
                placeholder: '例：让洛尘第一次为点火付代价，并暴露银辉在等他点火',
                onChange: (e) => setGoal(e.target.value),
              }),
              h('label', { style: { ...S.cardMeta, display: 'block', marginTop: 8 } }, '细纲摘要'),
              h('textarea', {
                style: { ...S.textarea, minHeight: 72, marginTop: 4 },
                value: summary,
                placeholder: '这一章发生什么、结尾钩子是什么',
                onChange: (e) => setSummary(e.target.value),
              }),
              h(
                'div',
                { style: { ...S.actions, justifyContent: 'flex-start' } },
                h(
                  'button',
                  {
                    type: 'button',
                    style: S.btn,
                    disabled: busy === 'beat',
                    onClick: async () => {
                      await onSave(goal, summary)
                      setEditing(false)
                    },
                  },
                  busy === 'beat' ? '保存中…' : '保存细纲',
                ),
                h('button', { type: 'button', style: S.ghost, onClick: () => setEditing(false) }, '取消'),
              ),
            )
          : null,
      )
    }

    function ForeshadowPanel({ items, chapterNo, busy, onResolve }) {
      const open = (items || [])
        .filter((item) => item.status === 'open')
        .filter((item) => !item.plantedChapter || item.plantedChapter <= chapterNo)
        .sort((a, b) => (a.dueChapter || 99999) - (b.dueChapter || 99999))
      return h(
        'div',
        { style: S.card },
        h(
          'div',
          { style: S.cardHead },
          h('div', { style: S.cardTitle }, '截至本章的未回收伏笔'),
          h('span', { style: S.cardMeta }, `${open.length} 条`),
        ),
        open.length
          ? open.map((item) =>
              h(
                'div',
                { key: item.id, style: { ...S.card, marginTop: 6 } },
                h(
                  'div',
                  { style: S.cardHead },
                  h('div', null, h('b', null, item.title), h('span', { style: S.chip }, item.kindLabel || item.kind)),
                  h(
                    'span',
                    { style: S.cardMeta },
                    `${item.plantedChapter ? `第 ${item.plantedChapter} 章埋` : '未标埋设章'}${item.dueChapter ? ` · 第 ${item.dueChapter} 章该还` : ''}`,
                  ),
                ),
                item.payoff ? h('p', { style: { margin: '5px 0 0', fontSize: 12 } }, `约定回收：${item.payoff}`) : null,
                item.note ? h('p', { style: S.cardMeta }, item.note) : null,
                h(
                  'button',
                  {
                    type: 'button',
                    style: { ...S.ghost, marginTop: 6 },
                    disabled: busy === `fs:${item.id}`,
                    onClick: () => onResolve(item.id),
                  },
                  busy === `fs:${item.id}` ? '更新中…' : '本章已回收',
                ),
              ),
            )
          : h('p', { style: S.hint }, '截止这一章没有未回收伏笔。新埋的伏笔写完后在「伏笔」页补一条。'),
        h('p', { style: S.hint }, '点「本章已回收」会把这条伏笔标成已还，并记在本章章号上；下一章不再提示。'),
      )
    }

    function VolumeEditorPanel({ volume, index = 1, settings, busy, onSave, startOpen = false }) {
      const [open, setOpen] = useState(startOpen || !volume)
      const [title, setTitle] = useState(volume?.title || `第${index}卷`)
      const [chapterFrom, setChapterFrom] = useState(String(volume?.chapterFrom || 1))
      const [chapterTo, setChapterTo] = useState(String(volume?.chapterTo || 100))
      const [powerLine, setPowerLine] = useState(volume?.powerLine || '')
      const [cityLine, setCityLine] = useState(volume?.cityLine || '')
      const [theme, setTheme] = useState(volume?.theme || '')
      const [summary, setSummary] = useState(volume?.summary || '')
      const [settingIds, setSettingIds] = useState(volume?.settingIds || [])
      useEffect(() => {
        setTitle(volume?.title || `第${index}卷`)
        setChapterFrom(String(volume?.chapterFrom || 1))
        setChapterTo(String(volume?.chapterTo || 100))
        setPowerLine(volume?.powerLine || '')
        setCityLine(volume?.cityLine || '')
        setTheme(volume?.theme || '')
        setSummary(volume?.summary || '')
        setSettingIds(volume?.settingIds || [])
        setOpen(startOpen || !volume)
      }, [volume?.id, volume?.updatedAt, startOpen])
      return h(
        'div',
        { style: S.card },
        h(
          'div',
          { style: S.cardHead },
          h('div', { style: S.cardTitle }, `第${index}卷大纲${volume ? '' : ' · 还没建'}`),
          h('button', { type: 'button', style: S.ghost, onClick: () => setOpen((v) => !v) }, open ? '收起' : volume ? '编辑' : '制定'),
        ),
        !open && volume
          ? h(
              'div',
              null,
              h('p', { style: { margin: '5px 0 0', fontSize: 12 } }, volume.summary || '还没有写第一卷概要。'),
              h('p', { style: S.cardMeta }, `第 ${volume.chapterFrom || '?'}–${volume.chapterTo || '?'} 章 · ${volume.theme || '未写主题'}`),
              volume.powerLine ? h('p', { style: S.cardMeta }, `力量线：${volume.powerLine}`) : null,
              volume.cityLine ? h('p', { style: S.cardMeta }, `城池线：${volume.cityLine}`) : null,
              (volume.settingIds || []).length
                ? h(
                    'div',
                    { style: { marginTop: 6 } },
                    volume.settingIds
                      .map((id) => settings.find((item) => item.id === id || item.settingId === id))
                      .filter(Boolean)
                      .map((item) => h('span', { key: item.id, style: S.chip }, item.title)),
                  )
                : null,
            )
          : h(
              'div',
              { style: S.briefGrid },
              h('label', { style: S.cardMeta }, '卷名', h('input', { style: S.input, value: title, onChange: (e) => setTitle(e.target.value) })),
              h(
                'div',
                { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 } },
                h('label', { style: S.cardMeta }, '起始章', h('input', { style: S.input, type: 'number', value: chapterFrom, onChange: (e) => setChapterFrom(e.target.value) })),
                h('label', { style: S.cardMeta }, '结束章', h('input', { style: S.input, type: 'number', value: chapterTo, onChange: (e) => setChapterTo(e.target.value) })),
              ),
              h('label', { style: S.cardMeta }, '主题', h('input', { style: S.input, value: theme, placeholder: '这一卷要证明什么', onChange: (e) => setTheme(e.target.value) })),
              h('label', { style: S.cardMeta }, '力量线', h('input', { style: S.input, value: powerLine, placeholder: '升级/代价怎么走', onChange: (e) => setPowerLine(e.target.value) })),
              h('label', { style: S.cardMeta }, '城池线', h('input', { style: S.input, value: cityLine, placeholder: '据点/势力怎么变', onChange: (e) => setCityLine(e.target.value) })),
              h(
                'label',
                { style: { ...S.cardMeta, ...S.briefWide } },
                '本卷关联设定（审稿时调用）',
                h(
                  'select',
                  {
                    multiple: true,
                    size: Math.min(Math.max(settings.length, 2), 6),
                    style: { ...S.input, minHeight: 74, marginTop: 4 },
                    value: settingIds,
                    onChange: (e) => setSettingIds([...e.target.selectedOptions].map((option) => option.value)),
                  },
                  settings.map((item) => h('option', { key: item.id, value: item.id }, `${item.catName || ''} · ${item.title}`)),
                ),
              ),
              h(
                'label',
                { style: { ...S.cardMeta, ...S.briefWide } },
                '第一卷概要',
                h('textarea', {
                  style: { ...S.textarea, minHeight: 100, marginTop: 4 },
                  value: summary,
                  placeholder: '第一卷从哪里开始、主要矛盾是什么、卷末局面变成什么样',
                  onChange: (e) => setSummary(e.target.value),
                }),
              ),
              h(
                'div',
                { style: { ...S.briefWide, ...S.actions, justifyContent: 'flex-start' } },
                h(
                  'button',
                  {
                    type: 'button',
                    style: S.btn,
                    disabled: busy === 'volume',
                    onClick: () =>
                      onSave({
                        id: volume?.id,
                        idx: index,
                        title,
                        chapterFrom: Number(chapterFrom) || 1,
                        chapterTo: Number(chapterTo) || 0,
                        powerLine,
                        cityLine,
                        theme,
                        summary,
                        settingIds,
                      }),
                  },
                  busy === 'volume' ? '保存中…' : '保存第一卷大纲',
                ),
              ),
            ),
      )
    }

    function StagePanel({ stage, volume, settings, busy, onSaveSettings }) {
      const [editing, setEditing] = useState(false)
      const [selected, setSelected] = useState(stage?.settingIds || [])
      useEffect(() => {
        setSelected(stage?.settingIds || [])
        setEditing(false)
      }, [stage?.id, stage?.updatedAt])
      if (!stage) return null
      const stageTitle = String(stage.title || '').replace(/^\s*\d+(?:\s*[-–—~至]\s*\d+)?\s*/, '')
      const refs = (stage.settingIds || [])
        .map((id) => settings.find((item) => item.id === id || item.settingId === id))
        .filter(Boolean)
      const volumeRefs = (volume?.settingIds || [])
        .map((id) => settings.find((item) => item.id === id || item.settingId === id))
        .filter(Boolean)
      return h(
        'details',
        { style: S.card, open: true },
        h(
          'summary',
          { style: { cursor: 'pointer', fontWeight: 600 } },
          `本阶段纲要 · 第 ${stage.chapterFrom || stage.chapterNo || '?'}–${stage.chapterTo || stage.chapterNo || '?'} 章${stageTitle ? ` · ${stageTitle}` : ''}`,
        ),
        h('p', { style: { margin: '8px 0 0', fontSize: 12 } }, stage.goal || '这一阶段还没有写目标。'),
        stage.summary ? h('p', { style: S.cardMeta }, stage.summary) : null,
        h(
          'div',
          { style: { marginTop: 6 } },
          h('span', { style: S.cardMeta }, '本阶段关联设定：'),
          refs.length
            ? refs.map((item) => h('span', { key: item.id, style: S.chip }, item.title))
            : h('span', { style: S.chip }, '未关联'),
          h(
            'button',
            {
              type: 'button',
              style: { ...S.ghost, padding: '2px 6px', marginLeft: 4 },
              onClick: () => setEditing((value) => !value),
            },
            editing ? '收起编辑' : '编辑关联',
          ),
        ),
        editing
          ? h(
              'div',
              { style: { marginTop: 6 } },
              h(
                'select',
                {
                  multiple: true,
                  size: Math.min(Math.max(settings.length, 4), 8),
                  style: { ...S.input, minHeight: 96 },
                  value: selected,
                  onChange: (e) => setSelected([...e.target.selectedOptions].map((option) => option.value)),
                },
                settings
                  .filter((item) => item.id || item.settingId)
                  .map((item) =>
                    h(
                      'option',
                      { key: item.id || item.settingId, value: item.id || item.settingId },
                      `${item.catName || ''} · ${item.title}`,
                    ),
                  ),
              ),
              h(
                'div',
                { style: { ...S.actions, justifyContent: 'flex-start', marginTop: 6 } },
                h(
                  'button',
                  {
                    type: 'button',
                    style: S.btn,
                    disabled: busy === 'stage-settings',
                    onClick: () => onSaveSettings(stage, selected),
                  },
                  busy === 'stage-settings' ? '保存中…' : '保存关联',
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    style: S.ghost,
                    onClick: () => {
                      setEditing(false)
                      setSelected(stage.settingIds || [])
                    },
                  },
                  '取消',
                ),
              ),
            )
          : null,
        volumeRefs.length
          ? h(
              'div',
              { style: { marginTop: 6 } },
              h('span', { style: S.cardMeta }, '本卷关联设定：'),
              volumeRefs.map((item) => h('span', { key: item.id, style: S.chip }, item.title)),
            )
          : null,
        h('p', { style: S.hint }, '审这一章会合并本卷、本阶段和本章的关联设定；正文右侧不再重复列一遍。'),
      )
    }

    function PackPanel({ pack }) {
      if (!pack) {
        return h('div', { style: S.card }, h('div', { style: S.cardTitle }, '来源设定包'), h('p', { style: S.hint }, '这本书不是从公开包开的，或包内卡已被替换。'))
      }
      return h(
        'div',
        { style: S.card },
        h('div', { style: S.cardHead }, h('div', { style: S.cardTitle }, '来源设定包'), h('span', { style: S.cardMeta }, `${pack.matchedCards}/${pack.totalCards} 张已进书`)),
        h('p', { style: { margin: '6px 0 0', fontWeight: 600 } }, pack.name),
        h('p', { style: S.cardMeta }, `${pack.genre || ''} · ${pack.matchedCards} 张匹配`),
        pack.desc ? h('p', { style: { margin: '6px 0 0', fontSize: 12 } }, pack.desc) : null,
        pack.example
          ? h('blockquote', { style: S.quote }, `${pack.example.slice(0, 180)}${pack.example.length > 180 ? '…' : ''}`)
          : null,
        pack.conflictNote ? h('p', { style: S.hint }, `包内冲突提醒：${pack.conflictNote}`) : null,
        pack.not_for ? h('p', { style: S.hint }, `不适用：${pack.not_for}`) : null,
        h(
          'a',
          {
            href: siteUrl(`/world/${encodeURIComponent(pack.genre)}/${encodeURIComponent(pack.id)}`),
            target: '_blank',
            rel: 'noreferrer',
            style: S.small,
          },
          '打开包页',
        ),
      )
    }

    function SceneCard({ scene, index, canUp, canDown, onChange, onRemove, onMove }) {
      const [more, setMore] = useState(false)
      const set = (key) => (event) => onChange({ ...scene, [key]: event.target.value })
      return h(
        'div',
        { style: { ...S.card, marginTop: 6, background: 'rgba(127,127,127,.035)' } },
        h(
          'div',
          { style: { display: 'flex', gap: 5, alignItems: 'center' } },
          h('span', { style: S.chip }, `场景 ${index + 1}`),
          h('input', {
            style: { ...S.input, flex: 1, minWidth: 0, padding: '4px 7px' },
            value: scene.title,
            placeholder: '地点 / 场景名',
            onChange: set('title'),
          }),
          h(
            'button',
            { type: 'button', style: { ...S.ghost, padding: '2px 5px' }, disabled: !canUp, onClick: () => onMove(-1) },
            '↑',
          ),
          h(
            'button',
            { type: 'button', style: { ...S.ghost, padding: '2px 5px' }, disabled: !canDown, onClick: () => onMove(1) },
            '↓',
          ),
          h('button', { type: 'button', style: { ...S.ghost, padding: '2px 5px' }, onClick: onRemove }, '删'),
        ),
        h(
          'div',
          { style: S.briefGrid },
          h(
            'label',
            { style: S.cardMeta },
            '本场目标（谁要什么）',
            h('textarea', { style: { ...S.textarea, minHeight: 46, marginTop: 4 }, value: scene.goal, onChange: set('goal') }),
          ),
          h(
            'label',
            { style: S.cardMeta },
            '阻碍',
            h('textarea', { style: { ...S.textarea, minHeight: 46, marginTop: 4 }, value: scene.obstacle, onChange: set('obstacle') }),
          ),
          h(
            'label',
            { style: { ...S.cardMeta, ...S.briefWide } },
            '转折 / 局面变化（本章结束后什么不可逆地变了）',
            h('textarea', { style: { ...S.textarea, minHeight: 46, marginTop: 4 }, value: scene.turn, onChange: set('turn') }),
          ),
          h(
            'label',
            { style: S.cardMeta },
            '场景功能',
            h('input', {
              style: S.input,
              value: scene.function,
              placeholder: '推进 / 爽点 / 关系 / 铺垫 / 喘息',
              onChange: set('function'),
            }),
          ),
          h(
            'label',
            { style: S.cardMeta },
            '详略 / 预算',
            h('input', {
              style: S.input,
              value: scene.weight,
              placeholder: '例：详写 600 字 / 略写 80 字',
              onChange: set('weight'),
            }),
          ),
        ),
        h(
          'button',
          {
            type: 'button',
            style: { ...S.ghost, marginTop: 6, padding: '2px 6px' },
            onClick: () => setMore((value) => !value),
          },
          more ? '收起补充' : '补充：视角 / 信息伏笔 / 出口钩子',
        ),
        more
          ? h(
              'div',
              { style: S.briefGrid },
              h(
                'label',
                { style: S.cardMeta },
                '视角人物',
                h('input', { style: S.input, value: scene.pov, onChange: set('pov') }),
              ),
              h(
                'label',
                { style: S.cardMeta },
                '时间 / 地点',
                h('input', { style: S.input, value: scene.place, onChange: set('place') }),
              ),
              h(
                'label',
                { style: { ...S.cardMeta, ...S.briefWide } },
                '信息 / 伏笔（读者得到什么；埋下或回收什么）',
                h('textarea', { style: { ...S.textarea, minHeight: 50, marginTop: 4 }, value: scene.reveal, onChange: set('reveal') }),
              ),
              h(
                'label',
                { style: { ...S.cardMeta, ...S.briefWide } },
                '出口钩子（怎么把读者推进下一场）',
                h('textarea', { style: { ...S.textarea, minHeight: 50, marginTop: 4 }, value: scene.exit, onChange: set('exit') }),
              ),
            )
          : scene.reveal || scene.exit
            ? h(
                'p',
                { style: { ...S.cardMeta, margin: '6px 0 0' } },
                [scene.reveal ? `信息：${scene.reveal}` : '', scene.exit ? `出口：${scene.exit}` : '']
                  .filter(Boolean)
                  .join(' · '),
              )
            : null,
      )
    }

    function BriefPanel({ chapter, beat, brief, work, settings, materials, draft, previousBrief, nextBrief, busy, onSave }) {
      const [open, setOpen] = useState(!brief || brief.status !== 'ready')
      const [outline, setOutline] = useState(brief?.outline || (brief?.goal || '').slice(0, 50))
      const [editScenes, setEditScenes] = useState(false)
      const [timePlace, setTimePlace] = useState(brief?.timePlace || '')
      const [goal, setGoal] = useState(brief?.goal || beat?.goal || '')
      const [summary, setSummary] = useState(brief?.summary || beat?.summary || '')
      const [scenes, setScenes] = useState(normalizeUiScenes(brief?.scenes))
      const [requiredSettings, setRequiredSettings] = useState(
        brief?.requiredSettingIds || (beat?.settingIds || []).slice(0, 3),
      )
      const [requiredMaterials, setRequiredMaterials] = useState(brief?.requiredMaterialIds || [])
      const [mustHit, setMustHit] = useState(brief?.mustHit || '')
      const [mustNot, setMustNot] = useState(brief?.mustNot || '')

      useEffect(() => {
        setOutline(brief?.outline || (brief?.goal || '').slice(0, 50))
        setTimePlace(brief?.timePlace || '')
        setGoal(brief?.goal || beat?.goal || '')
        setSummary(brief?.summary || beat?.summary || '')
        setScenes(normalizeUiScenes(brief?.scenes))
        setRequiredSettings(brief?.requiredSettingIds || (beat?.settingIds || []).slice(0, 3))
        setRequiredMaterials(brief?.requiredMaterialIds || [])
        setMustHit(brief?.mustHit || '')
        setMustNot(brief?.mustNot || '')
        setOpen(!brief || brief.status !== 'ready')
        setEditScenes(false)
      }, [chapter?.number, brief?.updatedAt, beat?.id])

      const settingOptions = settings
        .filter((item) => item.id || item.settingId)
        .map((item) => ({ value: item.id || item.settingId, label: `${item.catName || ''} · ${item.title}`, item }))
      const materialOptions = (materials || []).slice(0, 100).map((item) => ({
        value: item.id,
        label: `${item.catName || ''} · ${item.title}`,
        item,
      }))
      const missing = briefMissing({
        outline,
        goal,
        summary,
        scenes: scenes.filter(sceneHasContent),
        requiredSettingIds: requiredSettings,
      })
      const liveRange = briefRange(brief, work)
      const filledScenes = scenes.filter(sceneHasContent)
      const incompleteScenes = filledScenes.filter((scene) => !scene.turn || !scene.exit).length
      const uses = (item) => {
        const text = String(draft || '')
        if (!text) return false
        if (item.title && text.includes(item.title)) return true
        return (item.aliases || []).some((alias) => alias && text.includes(alias))
      }
      const selectedSettingItems = requiredSettings
        .map((id) => settings.find((item) => item.id === id || item.settingId === id))
        .filter(Boolean)
      const selectedMaterialItems = requiredMaterials
        .map((id) => materialOptions.find((option) => option.value === id)?.item)
        .filter(Boolean)

      return h(
        'div',
        { style: S.card },
        h(
          'div',
          { style: S.cardHead },
          h(
            'div',
            null,
            h('div', { style: S.cardTitle }, `本章大纲与细纲 · ${missing.length ? `缺 ${missing.length} 项` : '已就绪'}`),
            h(
              'div',
              { style: S.cardMeta },
              `全局设定：每章 ${fmtNum(liveRange.min)}–${fmtNum(liveRange.max)} 字 · ${work?.pov || '第三人称'} · 当前 ${fmtNum(chapter?.wordCount)} 字`,
            ),
          ),
          h('button', { type: 'button', style: S.ghost, onClick: () => setOpen((v) => !v) }, open ? '收起细纲' : '展开细纲'),
        ),
        h(
          'label',
          { style: { ...S.cardMeta, display: 'block', marginTop: 8 } },
          `本章大纲（50 字以内 · ${outline.length}/50）`,
          h('input', {
            style: { ...S.input, marginTop: 4 },
            maxLength: 50,
            value: outline,
            placeholder: '这一章一句话：谁做了什么，局面变成什么样',
            onChange: (e) => setOutline(e.target.value),
          }),
        ),
        !open
          ? h(
              'p',
              { style: S.hint },
              missing.length ? `缺：${missing.join('、')}` : '本章大纲、目标、摘要、细纲和必引设定都齐了。',
            )
          : h(
              'div',
              { style: S.briefGrid },
              editScenes ? h(
                'label',
                { style: S.cardMeta },
                '时间 / 地点',
                h('input', { style: S.input, value: timePlace, placeholder: '例：债期第二天，血藤堡核心舱', onChange: (e) => setTimePlace(e.target.value) }),
              ) : null,
              editScenes ? h(
                'label',
                { style: { ...S.cardMeta, ...S.briefWide } },
                '本章要办成什么',
                h('textarea', { style: { ...S.textarea, minHeight: 58, marginTop: 4 }, value: goal, placeholder: '这一章结束时，局面必须发生什么变化', onChange: (e) => setGoal(e.target.value) }),
              ) : null,
              editScenes ? h(
                'label',
                { style: { ...S.cardMeta, ...S.briefWide } },
                '本章摘要',
                h('textarea', { style: { ...S.textarea, minHeight: 70, marginTop: 4 }, value: summary, placeholder: '这一章发生什么、结尾钩子是什么', onChange: (e) => setSummary(e.target.value) }),
              ) : null,
              h(
                'div',
                { style: { ...S.briefWide, order: -1 } },
                h(
                  'div',
                  { style: { ...S.cardHead, marginTop: 2 } },
                  h(
                    'div',
                    null,
                    h('div', { style: { fontWeight: 600, fontSize: 12 } }, `本章细纲 · ${filledScenes.length} 场`),
                    h(
                      'div',
                      { style: S.cardMeta },
                      [
                        sceneBudget(scenes)
                          ? `预算合计 ${fmtNum(sceneBudget(scenes))} 字 · 目标 ${fmtNum(liveRange.min)}–${fmtNum(liveRange.max)} 字`
                          : '纯文本细纲；需要改结构时再点「编辑细纲」。',
                        incompleteScenes ? `待补：${incompleteScenes} 场缺转折或出口钩子` : '',
                      ]
                        .filter(Boolean)
                        .join(' · '),
                    ),
                  ),
                  h(
                    'div',
                    { style: { display: 'flex', gap: 4, flexWrap: 'wrap' } },
                    h(
                      'button',
                      { type: 'button', style: S.ghost, onClick: () => setEditScenes((value) => !value) },
                      editScenes ? '完成编辑' : '编辑细纲',
                    ),
                    editScenes
                      ? h(
                          'button',
                          { type: 'button', style: S.ghost, onClick: () => setScenes((items) => [...items, blankScene()]) },
                          '+ 加一场',
                        )
                      : null,
                  ),
                ),
                !editScenes
                  ? h(
                      'div',
                      { style: { marginTop: 8, fontSize: 12, lineHeight: 1.75, whiteSpace: 'pre-wrap' } },
                      timePlace ? h('p', { style: { margin: '0 0 6px' } }, `时间 / 地点：${timePlace}`) : null,
                      summary
                        ? h('p', { style: { margin: '0 0 8px' } }, summary)
                        : goal
                          ? h('p', { style: { margin: '0 0 8px' } }, goal)
                          : null,
                      filledScenes.length
                        ? h(
                            'ul',
                            { style: { margin: 0, paddingLeft: 18 } },
                            filledScenes.map((scene, index) =>
                              h(
                                'li',
                                { key: `read-scene-${index}`, style: { marginBottom: 6 } },
                                h('b', null, scene.title || `场景 ${index + 1}`),
                                '：',
                                [
                                  scene.goal,
                                  scene.obstacle ? `阻碍：${scene.obstacle}` : '',
                                  scene.turn ? `转折：${scene.turn}` : '',
                                  scene.reveal ? `信息/伏笔：${scene.reveal}` : '',
                                  scene.weight ? `详略：${scene.weight}` : '',
                                  scene.exit ? `出口：${scene.exit}` : '',
                                ]
                                  .filter(Boolean)
                                  .join('；'),
                              ),
                            ),
                          )
                        : h('p', { style: S.hint }, '还没有分场细纲。点「编辑细纲」先加一场。'),
                      mustHit ? h('p', { style: { ...S.cardMeta, whiteSpace: 'pre-wrap' } }, `必须做到：${mustHit}`) : null,
                      mustNot ? h('p', { style: { ...S.cardMeta, whiteSpace: 'pre-wrap' } }, `不能做：${mustNot}`) : null,
                    )
                  : null,
                editScenes
                  ? h(
                      'div',
                      { style: { marginTop: 6 } },
                      scenes.length
                        ? scenes.map((scene, index) =>
                            h(SceneCard, {
                              key: `scene-${index}`,
                              scene,
                              index,
                              canUp: index > 0,
                              canDown: index < scenes.length - 1,
                              onChange: (next) =>
                                setScenes((items) => items.map((item, i) => (i === index ? next : item))),
                              onRemove: () => setScenes((items) => items.filter((_, i) => i !== index)),
                              onMove: (delta) =>
                                setScenes((items) => {
                                  const next = [...items]
                                  const target = index + delta
                                  if (target < 0 || target >= next.length) return items
                                  ;[next[index], next[target]] = [next[target], next[index]]
                                  return next
                                }),
                            }),
                          )
                        : h(
                            'div',
                            { style: { ...S.emptyCard, marginTop: 6 } },
                            h('p', { style: S.hint }, '还没有分场。先加一场，把这一章要发生的第一件事写清楚。'),
                            h(
                              'button',
                              { type: 'button', style: S.btn, onClick: () => setScenes([blankScene()]) },
                              '加第一场',
                            ),
                          ),
                    )
                  : null,
              ),
              editScenes ? h(
                'label',
                { style: { ...S.cardMeta, ...S.briefWide } },
                '必引设定（本章只用这几条）',
                h(
                  'select',
                  {
                    multiple: true,
                    size: Math.min(Math.max(settingOptions.length, 2), 6),
                    style: { ...S.input, minHeight: 74, marginTop: 4 },
                    value: requiredSettings,
                    onChange: (e) => setRequiredSettings([...e.target.selectedOptions].map((option) => option.value)),
                  },
                  settingOptions.map((option) => h('option', { key: option.value, value: option.value }, option.label)),
                ),
              ) : null,
              editScenes && materialOptions.length
                ? h(
                    'label',
                    { style: { ...S.cardMeta, ...S.briefWide } },
                    '必引素材（可空）',
                    h(
                      'select',
                      {
                        multiple: true,
                        size: Math.min(Math.max(materialOptions.length, 2), 5),
                        style: { ...S.input, minHeight: 64, marginTop: 4 },
                        value: requiredMaterials,
                        onChange: (e) => setRequiredMaterials([...e.target.selectedOptions].map((option) => option.value)),
                      },
                      materialOptions.map((option) => h('option', { key: option.value, value: option.value }, option.label)),
                    ),
                  )
                : null,
              editScenes ? h(
                'label',
                { style: S.cardMeta },
                '必须做到',
                h('textarea', { style: { ...S.textarea, minHeight: 58, marginTop: 4 }, value: mustHit, placeholder: '例：第一场必须接住上一章结尾；章末必须留下新压力', onChange: (e) => setMustHit(e.target.value) }),
              ) : null,
              editScenes ? h(
                'label',
                { style: S.cardMeta },
                '不能做',
                h('textarea', { style: { ...S.textarea, minHeight: 58, marginTop: 4 }, value: mustNot, placeholder: '例：不许无代价越线；不许让角色解释设定', onChange: (e) => setMustNot(e.target.value) }),
              ) : null,
              h(
                'div',
                { style: { ...S.briefWide, ...S.actions, justifyContent: 'flex-start', marginTop: 2 } },
                h(
                  'button',
                  {
                    type: 'button',
                    style: S.btn,
                    disabled: busy === 'brief',
                    onClick: () =>
                      onSave({
                        title: chapter?.title || beat?.title || '',
                        outline,
                        targetWordsMin: liveRange.min,
                        targetWordsMax: liveRange.max,
                        pov: work?.pov || '第三人称',
                        timePlace,
                        goal,
                        summary,
                        scenes: scenes.filter(sceneHasContent),
                        requiredSettingIds: requiredSettings,
                        requiredMaterialIds: requiredMaterials,
                        mustHit,
                        mustNot,
                      }),
                  },
                  busy === 'brief' ? '保存中…' : '保存本章大纲',
                ),
                h('span', { style: S.hint }, missing.length ? `还缺：${missing.join('、')}` : '章节大纲已完整'),
              ),
            ),
        selectedSettingItems.length || selectedMaterialItems.length
          ? h(
              'div',
              { style: { marginTop: 8 } },
              h('div', { style: S.cardMeta }, '本章引用点'),
              selectedSettingItems.map((item) =>
                h('span', { key: `brief-set-${item.id}`, style: { ...S.chip, ...(uses(item) ? {} : S.dangerChip) } }, `${item.title}${uses(item) ? ' · 已出现' : ' · 未出现'}`),
              ),
              selectedMaterialItems.map((item) =>
                h('span', { key: `brief-mat-${item.id}`, style: { ...S.chip, ...(uses(item) ? {} : S.dangerChip) } }, `${item.title}${uses(item) ? ' · 已出现' : ' · 未出现'}`),
              ),
            )
          : null,
        previousBrief || nextBrief
          ? h(
              'div',
              { style: { marginTop: 8 } },
              h('div', { style: S.cardMeta }, '前后章衔接'),
              previousBrief
                ? h('p', { style: S.hint }, `上一章第 ${previousBrief.chapterNo} 章：${previousBrief.summary || previousBrief.goal || '没有大纲'}`)
                : null,
              nextBrief
                ? h('p', { style: S.hint }, `下一章第 ${nextBrief.chapterNo} 章：${nextBrief.goal || nextBrief.summary || '没有大纲'}`)
                : null,
            )
          : null,
      )
    }

    function WorksList({ auth, onOpen, onRetry, tick, onGo }) {
      const [state, setState] = useState({ loading: true, items: [], error: '' })
      const [createOpen, setCreateOpen] = useState(false)
      const [newTitle, setNewTitle] = useState('')
      const [creating, setCreating] = useState(false)
      const [message, setMessage] = useState('')

      useEffect(() => {
        let alive = true
        setState({ loading: true, items: [], error: '' })
        api('works')
          .then((data) => {
            if (alive) setState({ loading: false, items: data.items || [], error: '' })
          })
          .catch((error) => {
            if (alive) setState({ loading: false, items: [], error: error.code === 'login' ? 'login' : error.message })
          })
        return () => {
          alive = false
        }
      }, [tick])

      if (state.loading) return h('div', { style: S.empty }, '读取作品…')
      if (state.error === 'login') return h(Login, { onRetry })
      if (state.error) {
        return h(
          'div',
          { style: S.empty },
          h('p', null, `读取失败：${state.error}`),
          h('button', { type: 'button', style: S.ghost, onClick: onRetry }, '重试'),
        )
      }

      if (!auth.authenticated && !state.items.length) {
        return h(Login, { onRetry, note: '还没登录锚点站点，本机也没有可显示的作品。' })
      }

      const create = async () => {
        const title = newTitle.trim()
        if (!title) {
          setMessage('先填作品名')
          return
        }
        setCreating(true)
        setMessage('')
        try {
          const out = await api('works', {
            method: 'POST',
            body: JSON.stringify({ title }),
          })
          setNewTitle('')
          setCreateOpen(false)
          setState((current) => ({ ...current, items: [out, ...current.items] }))
          onOpen(out.id)
        } catch (error) {
          if (error.code === 'login') onRetry()
          else setMessage(error.message)
        } finally {
          setCreating(false)
        }
      }

      return h(
        'div',
        null,
        !auth.authenticated
          ? h(
              'div',
              { style: S.notice },
              h('span', null, '未登录 · 当前显示本机匿名数据'),
              h(Link, { path: '/login', style: S.small }, '去登录'),
            )
          : null,
        auth.authenticated
          ? h(
              'div',
              { style: S.section },
              h(
                'div',
                { style: S.cardHead },
                h('b', null, '我的作品'),
                h(
                  'button',
                  { type: 'button', style: S.ghost, onClick: () => setCreateOpen((open) => !open) },
                  createOpen ? '收起新建' : '新建作品',
                ),
              ),
              createOpen
                ? h(
                    'div',
                    { style: S.toolbar },
                    h('input', {
                      style: { ...S.input, flex: 1 },
                      value: newTitle,
                      placeholder: '作品名',
                      onChange: (event) => setNewTitle(event.target.value),
                      onKeyDown: (event) => {
                        if (event.key === 'Enter') create()
                      },
                    }),
                    h(
                      'button',
                      { type: 'button', style: S.btn, disabled: creating, onClick: create },
                      creating ? '创建中…' : '创建并打开',
                    ),
                  )
                : null,
              message ? h('p', { style: S.hint }, message) : null,
            )
          : null,
        !state.items.length
          ? h(
              'div',
              { style: S.empty },
              h('p', null, '账号里还没有作品。'),
              onGo
                ? h('button', { type: 'button', style: S.btn, onClick: () => onGo('genres') }, '去题材馆取一套')
                : null,
            )
          : state.items.map((item) =>
              h(
                'button',
                {
                  key: item.id,
                  type: 'button',
                  style: { ...S.row, ...S.workRow },
                  'aria-label': `打开作品：${item.title || '无标题'}`,
                  onClick: () => onOpen(item.id),
                },
                h(
                  'div',
                  { style: { minWidth: 0 } },
                  h('div', { style: S.title }, item.title || '（无标题）'),
                  h(
                    'div',
                    { style: S.meta },
                    `${item.genre || '未设题材'} · ${item.chapterCount || 0} 章 · ${(item.wordCount || 0).toLocaleString()} 字`,
                  ),
                  item.summary ? h('div', { style: S.meta }, String(item.summary).slice(0, 90)) : null,
                ),
                h('span', { style: S.open }, '打开 →'),
              ),
            ),
      )
    }

    function PacksView({ auth, onOpenWork, onRetry, tick, onOpenDetail }) {
      const [state, setState] = useState({ loading: true, items: [], genres: [], error: '' })
      const [genre, setGenre] = useState('')
      const [busy, setBusy] = useState('')
      const [message, setMessage] = useState('')
      const [needLogin, setNeedLogin] = useState(false)

      useEffect(() => {
        let alive = true
        setState({ loading: true, items: [], genres: [], error: '' })
        Promise.all([api('genres'), api('packs')])
          .then(([genres, packs]) => {
            if (alive) {
              setState({
                loading: false,
                items: packs.items || [],
                genres: genres.items || [],
                error: '',
              })
            }
          })
          .catch((error) => {
            if (alive) setState({ loading: false, items: [], genres: [], error: error.message })
          })
        return () => {
          alive = false
        }
      }, [tick])

      if (state.loading) return h('div', { style: S.empty }, '读取题材馆…')
      if (state.error) {
        return h(
          'div',
          { style: S.empty },
          h('p', null, `读取失败：${state.error}`),
          h('button', { type: 'button', style: S.ghost, onClick: onRetry }, '重试'),
        )
      }

      const shown = genre
        ? state.items.filter((pack) => String(pack.genreId || pack.genre || '') === genre)
        : state.items

      const usePack = async (packId) => {
        if (!auth.authenticated) {
          setNeedLogin(true)
          setMessage('浏览不需要登录；用设定包开书前先登录。')
          return
        }
        setBusy(packId)
        setMessage('')
        try {
          const out = await api(`packs/${encodeURIComponent(packId)}/use`, { method: 'POST', body: JSON.stringify({ newWork: true }) })
          onOpenWork(out.workId)
        } catch (error) {
          if (error.code === 'login') onRetry()
          else setMessage(error.message)
        } finally {
          setBusy('')
        }
      }

      return h(
        'div',
        { style: P.page },
        h(
          'div',
          { style: P.head },
          h('p', { style: P.kicker }, 'Genres · Packs'),
          h('h1', { style: P.title }, '题材馆'),
          h('p', { style: P.desc }, '先选题材，再看能开写的设定包。包页有一段写出来的样子；整包取用后，主设定和组件会进入你的作品。'),
        ),
        message ? h('div', { style: S.notice }, message) : null,
        needLogin && !auth.authenticated
          ? h(Login, { onRetry, note: '浏览不需要登录；用设定包开书前先登录。' })
          : null,
        h(
          'div',
          { style: P.pills },
          h(
            'button',
            { type: 'button', style: genre ? P.pill : { ...P.pill, ...P.pillOn }, onClick: () => setGenre('') },
            `全部 ${state.items.length}`,
          ),
          state.genres.map((item) =>
            h(
              'button',
              {
                key: item.genreId || item.genre,
                type: 'button',
                style: genre === String(item.genreId || item.genre) ? { ...P.pill, ...P.pillOn } : P.pill,
                onClick: () => setGenre(String(item.genreId || item.genre)),
              },
              `${item.genre}${item.packs ? ` · ${item.packs}` : ' · 建设中'}`,
            ),
          ),
        ),
        shown.length
          ? h(
              'div',
              { style: P.grid },
              shown.map((pack) =>
                h(
                  'div',
                  {
                    key: pack.id,
                    ...clickableCardProps({
                      label: `打开设定包：${pack.name || '未命名'}`,
                      onClick: () =>
                        onOpenDetail(
                          `/world/${encodeURIComponent(pack.genre || '')}/${encodeURIComponent(pack.id)}`,
                          pack.name,
                        ),
                    }),
                  },
                  h(
                    'div',
                    { style: S.cardHead },
                    h('b', null, pack.name),
                  ),
                  pack.desc ? h('p', { style: { margin: '7px 0 0', fontSize: 12.5, lineHeight: 1.65 } }, pack.desc) : null,
                  h(
                    'div',
                    { style: { ...S.actions, justifyContent: 'flex-start', marginTop: 10 } },
                    h(
                      'button',
                      {
                        type: 'button',
                        style: S.btn,
                        disabled: busy === pack.id,
                        onClick: (event) => {
                          event.stopPropagation()
                          usePack(pack.id)
                        },
                        onKeyDown: (event) => event.stopPropagation(),
                      },
                      busy === pack.id ? '开书中…' : '用这套开书',
                    ),
                  ),
                ),
              ),
            )
          : h('div', { style: S.empty }, genre ? '这个题材还在建设中，先看其他题材。' : '还没有公开的设定包。'),
      )
    }

    function PublicCard({ item, onOpenDetail }) {
      return h(
        'div',
        clickableCardProps({
          label: `打开素材卡：${item.title || '未命名'}`,
          onClick: () => onOpenDetail(`/card/${encodeURIComponent(item.id)}`, item.title || '详情'),
        }),
        h(
          'div',
          { style: S.cardHead },
          h('b', { style: { minWidth: 0 } }, item.title || '（未命名）'),
          h('span', { style: { ...S.cardMeta, flex: 'none', opacity: 0.45 }, 'aria-hidden': 'true' }, '›'),
        ),
        item.summary ? h('p', { style: { margin: '7px 0 0', fontSize: 12.5, lineHeight: 1.7 } }, item.summary) : null,
      )
    }

    function TopicLink({ item, onOpenDetail }) {
      return h(
        'div',
        {
          ...clickableCardProps({
            label: `打开主题：${item.title || '未命名'}`,
            onClick: () => onOpenDetail(`/card/${encodeURIComponent(item.id)}`, item.title || '主题'),
            style: S.topic,
          }),
          className: 'anchor-plugin-card anchor-topic-item',
        },
        h(
          'div',
          { style: S.topicTitle },
          h('b', { style: { display: 'block', fontSize: 13.5, fontWeight: 500 } }, item.title || '（未命名）'),
          item.kind === 'category' ? h('span', { style: S.chip }, '分类') : null,
        ),
        item.summary ? h('div', { className: 'anchor-topic-summary' }, item.summary) : null,
      )
    }

    function HomeView({ onGo }) {
      const [state, setState] = useState({ loading: true, stats: null, genres: [], packs: [], error: '' })

      useEffect(() => {
        let alive = true
        Promise.all([api('stats'), api('genres'), api('packs')])
          .then(([stats, genres, packs]) => {
            if (alive) {
              setState({ loading: false, stats, genres: genres.items || [], packs: packs.items || [], error: '' })
            }
          })
          .catch((error) => {
            if (alive) setState({ loading: false, stats: null, genres: [], packs: [], error: error.message })
          })
        return () => {
          alive = false
        }
      }, [])

      if (state.loading) return h('div', { style: S.empty }, '读取首页…')
      if (state.error) return h('div', { style: S.empty }, `读取失败：${state.error}`)
      const ready = state.genres.filter((genre) => Number(genre.packs) > 0)
      return h(
        'div',
        { style: P.page },
        h(
          'div',
          { style: P.head },
          h('p', { style: P.kicker }, '题材馆 · 设定包 · 素材卡'),
          h('h1', { style: P.title }, '一个能开书的世界观，不用从零想三天'),
          h(
            'p',
            { style: P.desc },
            '力量体系、势力、地名、第一条冲突——先拿一套能开写的；写完一章，锚点会按这套设定对一遍。',
          ),
          h(
            'div',
            { style: P.heroActions },
            h('button', { type: 'button', style: S.btn, onClick: () => onGo('genres') }, '用现成包开书'),
            h('button', { type: 'button', style: S.ghost, onClick: () => onGo('works') }, '打开我的作品'),
            h('button', { type: 'button', style: S.ghost, onClick: () => onGo('cards') }, '浏览素材卡'),
          ),
        ),
        h(
          'div',
          { style: P.stats },
          [
            ['categories', state.stats?.categories || 0, '设定分类'],
            ['themes', state.stats?.themes || 0, '设定主题'],
            ['materials', state.stats?.materials || 0, '素材'],
            ['cards', state.stats?.cards || 0, '素材卡'],
            ['packs', state.stats?.packs ?? state.packs.length, '设定包'],
          ].map(([key, value, label]) =>
            h('div', { key, style: P.stat }, h('div', { style: P.statN }, fmtNum(value)), h('div', { style: P.statL }, label)),
          ),
        ),
        h('h2', { style: P.sectionTitle }, '现在能开写'),
        ready.length
          ? h(
              'div',
              { style: P.pills },
              ready.map((genre) =>
                h(
                  'button',
                  { key: genre.genreId || genre.genre, type: 'button', style: P.pill, onClick: () => onGo('genres') },
                  `${genre.genre} · ${genre.packs} 个包`,
                ),
              ),
            )
          : h('p', { style: S.hint }, '还没有可开写的包，先看素材卡或设定库。'),
        state.packs.length
          ? h(
              'div',
              { style: P.grid },
              state.packs.slice(0, 6).map((pack) =>
                h(
                  'div',
                  { key: pack.id, style: S.card },
                  h('b', null, pack.name),
                  h('span', { style: S.chip }, pack.genre || '未设题材'),
                  pack.desc ? h('p', { style: S.cardMeta }, String(pack.desc).slice(0, 130)) : null,
                  h(
                    'div',
                    { style: { ...S.actions, justifyContent: 'flex-start', marginTop: 8 } },
                    h('button', { type: 'button', style: S.ghost, onClick: () => onGo('genres') }, '去题材馆'),
                  ),
                ),
              ),
            )
          : null,
      )
    }

    function CardsView({ onRetry, tick, onOpenDetail }) {
      const [genre, setGenre] = useState('')
      const [state, setState] = useState({ loading: true, items: [], genres: [], error: '' })

      useEffect(() => {
        let alive = true
        setState((current) => ({ ...current, loading: true, error: '' }))
        const suffix = genre ? `&genre=${encodeURIComponent(genre)}` : ''
        Promise.all([api('genres'), api(`cards?limit=180${suffix}`)])
          .then(([genres, cards]) => {
            if (alive) {
              setState({ loading: false, items: cards.items || [], genres: genres.items || [], error: '' })
            }
          })
          .catch((error) => {
            if (alive) setState({ loading: false, items: [], genres: [], error: error.message })
          })
        return () => {
          alive = false
        }
      }, [genre, tick])

      if (state.loading) return h('div', { style: S.empty }, '读取素材卡…')
      if (state.error) {
        return h(
          'div',
          { style: S.empty },
          h('p', null, `读取失败：${state.error}`),
          h('button', { type: 'button', style: S.ghost, onClick: onRetry }, '重试'),
        )
      }
      return h(
        'div',
        { style: P.page },
        h(
          'div',
          { style: P.head },
          h('p', { style: P.kicker }, 'Cards'),
          h('h1', { style: P.title }, '素材卡'),
          h('p', { style: P.desc }, '公开设定里的最小可用单元。先看它能不能判断、能不能引用，再决定要不要收进自己的素材箱。'),
        ),
        h(
          'div',
          { style: P.pills },
          h(
            'button',
            { type: 'button', style: genre ? P.pill : { ...P.pill, ...P.pillOn }, onClick: () => setGenre('') },
            '全部',
          ),
          state.genres
            .filter((item) => Number(item.cards) > 0)
            .map((item) =>
              h(
                'button',
                {
                  key: item.genreId || item.genre,
                  type: 'button',
                  style: genre === String(item.genreId || item.genre) ? { ...P.pill, ...P.pillOn } : P.pill,
                  onClick: () => setGenre(String(item.genreId || item.genre)),
                },
                `${item.genre} · ${item.cards}`,
              ),
            ),
        ),
        state.items.length
          ? h('div', { style: P.grid }, state.items.map((item) => h(PublicCard, { key: item.id, item, onOpenDetail })))
          : h('div', { style: S.empty }, '这个筛选下还没有素材卡。'),
      )
    }

    const GROUP_DESC = {
      题材: '先定读者预期：类型、气质、市场与边界。',
      世界: '什么可能、什么不可能；力量、地理、势力、经济都要能推出后果。',
      人物: '按压力下的选择写人，不按简历写人。',
      写法: '结构、冲突、桥段、台词与视角纪律。',
    }

    function SettingsGroupView({ group, onRetry, tick, onOpenDetail }) {
      const [activeCat, setActiveCat] = useState('')
      const [activeTag, setActiveTag] = useState('')
      const [treeGroups, setTreeGroups] = useState([])
      const [state, setState] = useState({ loading: true, items: [], total: 0, error: '' })

      useEffect(() => {
        let alive = true
        setState((current) => ({ ...current, loading: true, error: '' }))
        Promise.all([api(`settings?group=${encodeURIComponent(group)}&limit=200`), api('tree')])
          .then(([data, tree]) => {
            if (!alive) return
            const groups = tree.groups || []
            const cats = groups.find((item) => item.name === group)?.categories || []
            setTreeGroups(groups)
            setActiveCat((current) => (cats.some((item) => item.id === current) ? current : cats[0]?.id || ''))
            setActiveTag('')
            setState({ loading: false, items: data.items || [], total: data.total || 0, error: '' })
          })
          .catch((error) => {
            if (alive) setState({ loading: false, items: [], total: 0, error: error.message })
          })
        return () => {
          alive = false
        }
      }, [group, tick])

      if (state.loading) return h('div', { style: S.empty }, `读取${group}设定…`)
      if (state.error) {
        return h(
          'div',
          { style: S.empty },
          h('p', null, `读取失败：${state.error}`),
          h('button', { type: 'button', style: S.ghost, onClick: onRetry }, '重试'),
        )
      }
      const items = state.items || []
      const groupCategories = treeGroups.find((item) => item.name === group)?.categories || []
      const activeCategory = groupCategories.find((item) => item.id === activeCat) || null
      const visibleItems = activeCat ? items.filter((item) => item.catId === activeCat) : items
      const themes = visibleItems.filter((item) => item.kind === 'theme')
      const tagCounts = new Map()
      for (const item of themes) {
        for (const tag of Array.isArray(item.tags) ? item.tags : []) {
          if (tag) tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1)
        }
      }
      const tagFacets = [...tagCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh'))
      const matchingThemes = activeTag
        ? themes.filter((item) => Array.isArray(item.tags) && item.tags.includes(activeTag))
        : visibleItems
      const categoryPages = visibleItems.filter(
        (item) => item.kind === 'category' || (!item.parentId && Number(item.childCount) > 0),
      )
      const categories = activeTag
        ? categoryPages.filter((category) => matchingThemes.some((item) => item.parentId === category.id))
        : categoryPages
      const categoryIds = new Set(categories.map((item) => item.id))
      const childrenOf = (id) =>
        activeTag ? matchingThemes.filter((item) => item.parentId === id) : visibleItems.filter((item) => item.parentId === id)
      const loose = activeTag
        ? matchingThemes.filter((item) => !categoryIds.has(item.parentId))
        : visibleItems.filter(
            (item) => !categoryIds.has(item.id) && (!item.parentId || !categoryIds.has(item.parentId)),
          )
      const hasResults = activeTag ? matchingThemes.length > 0 : visibleItems.length > 0
      return h(
        'div',
        { style: P.page },
        h(
          'div',
          { style: P.head },
          h('p', { style: P.kicker }, 'Settings'),
          h('h1', { style: P.title }, `${group}设定`),
          h('p', { style: P.desc }, GROUP_DESC[group] || '公开设定库。'),
        ),
        groupCategories.length
          ? h(
              'nav',
              { className: 'anchor-group-tabs', role: 'tablist', 'aria-label': `${group}二级分类` },
              groupCategories.map((category) =>
                h(
                  'button',
                  {
                    key: category.id,
                    type: 'button',
                    role: 'tab',
                    'aria-selected': activeCat === category.id,
                    className: `anchor-group-tab${activeCat === category.id ? ' is-on' : ''}`,
                    onClick: () => {
                      setActiveCat(category.id)
                      setActiveTag('')
                    },
                  },
                  category.name,
                  h('span', null, category.published ?? category.total ?? 0),
                ),
              ),
            )
          : null,
        tagFacets.length
          ? h(
              'div',
              { style: { ...P.pills, margin: '2px 0 14px' }, role: 'group', 'aria-label': '按标签筛选' },
              h('span', { style: { alignSelf: 'center', marginRight: 2, fontSize: 11.5, opacity: 0.55 } }, '按标签筛选'),
              h(
                'button',
                {
                  type: 'button',
                  style: activeTag ? P.pill : { ...P.pill, ...P.pillOn },
                  onClick: () => setActiveTag(''),
                },
                '全部',
              ),
              tagFacets.slice(0, 18).map(([tag, count]) =>
                h(
                  'button',
                  {
                    key: tag,
                    type: 'button',
                    style: activeTag === tag ? { ...P.pill, ...P.pillOn } : P.pill,
                    onClick: () => setActiveTag(activeTag === tag ? '' : tag),
                  },
                  `${tag} ${count}`,
                ),
              ),
            )
          : null,
        hasResults
          ? categories.length
            ? h(
                'div',
                null,
                h(
                  'div',
                  { className: 'anchor-category-grid' },
                  categories.map((category, index) => {
                    const kids = childrenOf(category.id)
                    return h(
                      'section',
                      {
                        key: category.id,
                        style: { marginTop: 18, paddingTop: 10, borderTop: `1px solid ${T.line}` },
                      },
                      h(
                        'div',
                        { style: { display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' } },
                        h(
                          'span',
                          { style: { fontSize: 11, opacity: 0.45, fontVariantNumeric: 'tabular-nums' } },
                          String(index + 1).padStart(2, '0'),
                        ),
                        h(
                          'button',
                          {
                            type: 'button',
                            style: {
                              border: 0, background: 'transparent', padding: 0, color: 'inherit',
                              font: `600 18px/1.35 ${T.serif}`, cursor: 'pointer', textAlign: 'left',
                            },
                            onClick: () =>
                              onOpenDetail(
                                `/card/${encodeURIComponent(category.id)}`,
                                category.title || '分类',
                              ),
                          },
                          category.title || '（未命名）',
                        ),
                        h('span', { style: S.chip }, `${kids.length} 个细分`),
                      ),
                      category.summary
                        ? h('p', { className: 'anchor-category-summary' }, category.summary)
                        : null,
                      kids.length
                        ? h(
                            'div',
                            { className: 'anchor-topic-grid' },
                            kids.map((item) => h(TopicLink, { key: item.id, item, onOpenDetail })),
                          )
                        : h('p', { style: S.hint }, '这个分类下还没有公开主题。'),
                    )
                  }),
                ),
                loose.length
                  ? h(
                      'section',
                      { style: { marginTop: 18, paddingTop: 10, borderTop: `1px solid ${T.line}` } },
                      h('h2', { style: { margin: '0 0 8px', fontFamily: T.serif, fontSize: 18, fontWeight: 500 } }, '未归类'),
                      h(
                        'div',
                        { className: 'anchor-topic-grid' },
                        loose.map((item) => h(TopicLink, { key: item.id, item, onOpenDetail })),
                      ),
                    )
                  : null,
              )
            : h(
                'div',
                { style: { ...P.grid, marginTop: 10 } },
                (activeTag ? matchingThemes : visibleItems).map((item) =>
                  h(PublicCard, { key: item.id, item, onOpenDetail }),
                ),
              )
          : h('div', { style: S.empty }, activeTag ? `没有带「${activeTag}」标签的设定。` : '这一组还没有公开设定。'),
      )
    }

    function MaterialsView({ auth, onRetry, tick, onOpenDetail }) {
      const [state, setState] = useState({ loading: true, items: [], total: 0, error: '' })

      useEffect(() => {
        let alive = true
        if (!auth.authenticated) {
          setState({ loading: false, items: [], total: 0, error: '' })
          return () => {
            alive = false
          }
        }
        setState({ loading: true, items: [], total: 0, error: '' })
        api('materials')
          .then((data) => {
            if (alive) setState({ loading: false, items: data.items || [], total: data.total || 0, error: '' })
          })
          .catch((error) => {
            if (alive) setState({ loading: false, items: [], total: 0, error: error.message })
          })
        return () => {
          alive = false
        }
      }, [auth.authenticated, tick])

      if (!auth.authenticated) {
        return h(
          'div',
          { style: P.page },
          h('h1', { style: P.title }, '我的素材'),
          h(Login, { onRetry, note: '登录后查看你自己的素材箱。' }),
        )
      }
      if (state.loading) return h('div', { style: S.empty }, '读取素材…')
      if (state.error) return h('div', { style: S.empty }, `读取失败：${state.error}`)
      return h(
        'div',
        { style: P.page },
        h(
          'div',
          { style: P.head },
          h('p', { style: P.kicker }, 'My materials'),
          h('h1', { style: P.title }, '我的素材'),
          h('p', { style: P.desc }, '你自己的副本，不跟公开库一起变。写书时可以直接从素材箱补齐空格。'),
          h(
            'div',
            { style: P.heroActions },
            h(
              'button',
              { type: 'button', style: S.ghost, onClick: () => onOpenDetail?.('/me/materials', '我的素材') },
              '管理素材',
            ),
          ),
        ),
        h('p', { style: S.hint }, `${state.total} 条素材`),
        state.items.length
          ? h(
              'div',
              { style: { ...P.grid, marginTop: 10 } },
              state.items.map((item) =>
                h(
                  'div',
                  { key: item.id, style: S.card },
                  h('div', { style: S.cardHead }, h('b', null, item.title || '（未命名）'), h('span', { style: S.cardMeta }, item.catName || '')),
                  item.summary ? h('p', { style: S.cardMeta }, item.summary) : null,
                  item.constraints ? h('div', { style: S.constraint }, item.constraints) : null,
                ),
              ),
            )
          : h('div', { style: S.empty }, '素材箱还是空的。在站点里收藏或拆解一段稿子后，会出现在这里。'),
      )
    }

    function ClipsView({ auth, onRetry, tick, onOpenDetail }) {
      const [state, setState] = useState({ loading: true, items: [], error: '' })
      const [version, setVersion] = useState(0)
      const [message, setMessage] = useState('')

      useEffect(() => {
        let alive = true
        if (!auth.authenticated) {
          setState({ loading: false, items: [], error: '' })
          return () => {
            alive = false
          }
        }
        setState({ loading: true, items: [], error: '' })
        api('clips')
          .then((data) => {
            if (alive) setState({ loading: false, items: data.items || [], error: '' })
          })
          .catch((error) => {
            if (alive) setState({ loading: false, items: [], error: error.message })
          })
        return () => {
          alive = false
        }
      }, [auth.authenticated, tick, version])

      const remove = async (settingId) => {
        setMessage('')
        try {
          await api(`clips/${encodeURIComponent(settingId)}`, { method: 'DELETE' })
          setVersion((n) => n + 1)
        } catch (error) {
          setMessage(error.message)
        }
      }

      if (!auth.authenticated) {
        return h(
          'div',
          { style: P.page },
          h('h1', { style: P.title }, '我的收藏'),
          h(Login, { onRetry, note: '登录后查看你收藏的设定。' }),
        )
      }
      if (state.loading) return h('div', { style: S.empty }, '读取收藏…')
      if (state.error) return h('div', { style: S.empty }, `读取失败：${state.error}`)
      return h(
        'div',
        { style: P.page },
        h(
          'div',
          { style: P.head },
          h('p', { style: P.kicker }, 'My clips'),
          h('h1', { style: P.title }, '我的收藏'),
          h('p', { style: P.desc }, '看中什么就先存下来。收藏指向公开库；库改了，它跟着变。'),
          h(
            'div',
            { style: P.heroActions },
            h(
              'button',
              { type: 'button', style: S.ghost, onClick: () => onOpenDetail?.('/me/clips', '我的收藏') },
              '管理收藏',
            ),
          ),
        ),
        message ? h('div', { style: S.notice }, message) : null,
        state.items.length
          ? h(
              'div',
              { style: { ...P.grid, marginTop: 10 } },
              state.items.map((item) =>
                h(
                  'div',
                  {
                    key: item.id,
                    ...clickableCardProps({
                      label: item.available ? `打开设定：${item.title || '未命名'}` : undefined,
                      onClick: item.available
                        ? () => onOpenDetail(`/card/${encodeURIComponent(item.settingId)}`, item.title || '详情')
                        : undefined,
                    }),
                  },
                  h(
                    'div',
                    { style: S.cardHead },
                    h('div', null, h('b', null, item.title || '（条目已删除）'), h('span', { style: S.chip }, item.catName || '未分类')),
                    h('span', { style: S.cardMeta }, item.available ? '可用' : '来源已下架'),
                  ),
                  item.summary ? h('p', { style: S.cardMeta }, item.summary) : null,
                  h(
                    'div',
                    { style: { ...S.actions, justifyContent: 'flex-start', marginTop: 8 } },
                    h(
                      'button',
                      {
                        type: 'button',
                        style: S.ghost,
                        onClick: (event) => {
                          event.stopPropagation()
                          remove(item.settingId)
                        },
                        onKeyDown: (event) => event.stopPropagation(),
                      },
                      '移出',
                    ),
                  ),
                ),
              ),
            )
          : h('div', { style: S.empty }, '还没有收藏。在设定详情里点收藏，就会出现在这里。'),
      )
    }

    function AboutView() {
      return h(
        'div',
        { style: P.page },
        h(
          'div',
          { style: P.head },
          h('p', { style: P.kicker }, 'About'),
          h('h1', { style: P.title }, '关于锚点'),
          h('p', { style: P.desc }, '锚点是一本给写长篇小说的人用的设定字典：22 个分类，把类型、世界、人物、写法写成可以判断、可以引用的条目。'),
        ),
        h('h2', { style: P.sectionTitle }, '三种东西，别混'),
        h(
          'div',
          { style: S.card },
          h('p', { style: { margin: 0, fontSize: 12.5, lineHeight: 1.8 } },
            '收藏夹：指向库里的条目，库改它跟着变。\n我的素材：你自己的一份副本，库改不影响它。\n作品里的设定：为这一本书改过的稿子，有版本、可回滚。'),
        ),
        h('h2', { style: P.sectionTitle }, '数据与授权'),
        h(
          'div',
          { style: S.card },
          h('p', { style: { margin: 0, fontSize: 12.5, lineHeight: 1.8 } },
            '本地运行时，收藏、素材、作品和章节都在你的机器上。库内设定按 CC BY-NC-SA 4.0 开放；你自己的设定与稿子归你。'),
          h('div', { style: { ...S.actions, justifyContent: 'flex-start', marginTop: 10 } },
            h(Link, { path: '/license.html', style: S.ghost }, '内容授权'),
          ),
        ),
        h('h2', { style: P.sectionTitle }, '边界'),
        h('p', { style: S.hint }, '锚点不替你写正文，也不把你的选择藏起来。审稿只给带原文证据的结论；改不改，由作者决定。'),
      )
    }

    function SettingsView({ auth, onRetry, onLoggedOut, onOpenDetail }) {
      const [busy, setBusy] = useState('')
      const [message, setMessage] = useState('')

      const logout = async () => {
        setBusy('logout')
        setMessage('')
        try {
          await api('auth/logout', { method: 'POST', body: '{}' })
        } catch {
          /* 本地令牌无论如何清掉 */
        } finally {
          setSession('')
          setBusy('')
          onLoggedOut?.()
        }
      }

      if (!auth.authenticated) {
        return h(
          'div',
          { style: P.page },
          h('h1', { style: P.title }, '设置'),
          h(Login, { onRetry, note: '登录后查看账号状态与插件登录态。' }),
        )
      }
      return h(
        'div',
        { style: P.page },
        h(
          'div',
          { style: P.head },
          h('p', { style: P.kicker }, 'Settings'),
          h('h1', { style: P.title }, '设置'),
          h('p', { style: P.desc }, '这里放插件里的账号状态；设备会话和站点级资料在设置页里处理。'),
        ),
        h(
          'div',
          { style: S.card },
          h('div', { style: S.cardHead }, h('b', null, '当前账号'), h('span', { style: S.cardMeta }, '已登录')),
          h('p', { style: { margin: '7px 0 0', fontSize: 13 } }, auth.account?.email || '账号已登录'),
          message ? h('p', { style: S.hint }, message) : null,
          h(
            'div',
            { style: { ...S.actions, justifyContent: 'flex-start', marginTop: 10 } },
            h(
              'button',
              { type: 'button', style: S.ghost, onClick: () => onOpenDetail?.('/settings', '设置') },
              '账号与设备',
            ),
            h('button', { type: 'button', style: S.ghost, disabled: busy === 'logout', onClick: logout }, busy === 'logout' ? '退出中…' : '退出登录'),
          ),
        ),
        h('p', { style: S.hint }, '插件会话存在本机 localStorage，用 x-aeocc-session 交给宿主代理，不写入 DSH 账号。'),
      )
    }

    function SearchView({ query, onRetry, tick, onOpenDetail }) {
      const [state, setState] = useState({ loading: true, items: [], count: 0, error: '' })

      useEffect(() => {
        let alive = true
        if (!query.trim()) {
          setState({ loading: false, items: [], count: 0, error: '' })
          return () => {
            alive = false
          }
        }
        setState({ loading: true, items: [], count: 0, error: '' })
        api(`search?q=${encodeURIComponent(query)}&limit=40`)
          .then((data) => {
            if (alive) setState({ loading: false, items: data.items || [], count: data.count || 0, error: '' })
          })
          .catch((error) => {
            if (alive) setState({ loading: false, items: [], count: 0, error: error.message })
          })
        return () => {
          alive = false
        }
      }, [query, tick])

      if (!query.trim()) return h('div', { style: S.empty }, '在左上角输入关键词，检索设定、别名、标签。')
      if (state.loading) return h('div', { style: S.empty }, '检索中…')
      if (state.error) {
        return h(
          'div',
          { style: S.empty },
          h('p', null, `检索失败：${state.error}`),
          h('button', { type: 'button', style: S.ghost, onClick: onRetry }, '重试'),
        )
      }
      return h(
        'div',
        { style: P.page },
        h(
          'div',
          { style: P.head },
          h('p', { style: P.kicker }, 'Search'),
          h('h1', { style: P.title }, `检索「${query}」`),
          h('p', { style: P.desc }, `${state.count} 条命中。结果只能回到公开设定，不包含你的私有作品。`),
        ),
        state.items.length
          ? h(
              'div',
              { style: { ...P.grid, marginTop: 10 } },
              state.items.map((item) => h(PublicCard, { key: item.id, item, onOpenDetail })),
            )
          : h('div', { style: S.empty }, '没有命中。换个写法，或去题材馆按分类看。'),
      )
    }

    function EmbeddedWork({ workId, onBack }) {
      const [channel] = useState(
        () => `anchor-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`,
      )
      const iframeRef = useRef(null)
      const src = `${ORIGIN}/me/works/${encodeURIComponent(workId)}?embed=1&channel=${encodeURIComponent(channel)}`

      useEffect(() => {
        const onMessage = (event) => {
          const frame = iframeRef.current
          const data = event.data || {}
          if (!frame || event.source !== frame.contentWindow) return
          if (data.type !== 'anchor:ready' || data.channel !== channel) return
          try {
            frame.contentWindow.postMessage(
              { type: 'anchor:session', channel, token: sessionToken },
              ORIGIN,
            )
          } catch {
            /* iframe 失焦或已卸载 */
          }
        }
        window.addEventListener('message', onMessage)
        return () => window.removeEventListener('message', onMessage)
      }, [channel])

      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 } },
        h(
          'div',
          { style: S.bar },
          h('button', { type: 'button', style: S.tab, onClick: onBack }, '← 作品'),
          h('b', null, '作品'),
          h('span', { style: { flex: 1 } }),
          h(Link, { path: `/me/works/${encodeURIComponent(workId)}`, style: S.small }, '新窗口打开'),
        ),
        h('iframe', {
          ref: iframeRef,
          title: '锚点作品',
          src,
          allow: 'clipboard-read; clipboard-write',
          style: {
            flex: '1 1 auto',
            width: '100%',
            minHeight: '70vh',
            border: 0,
            background: 'transparent',
          },
        }),
      )
    }

    function EmbeddedPage({ url, title, onBack }) {
      const [channel] = useState(
        () => `anchor-detail-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`,
      )
      const iframeRef = useRef(null)
      const src = `${ORIGIN}${url}${url.includes('?') ? '&' : '?'}embed=1&channel=${encodeURIComponent(channel)}`

      const sendSession = () => {
        const frame = iframeRef.current
        if (!frame?.contentWindow) return
        try {
          frame.contentWindow.postMessage(
            { type: 'anchor:session', channel, token: sessionToken },
            ORIGIN,
          )
        } catch {
          /* iframe 失焦或已卸载 */
        }
      }

      useEffect(() => {
        const onMessage = (event) => {
          const frame = iframeRef.current
          const data = event.data || {}
          if (!frame || event.source !== frame.contentWindow) return
          if (data.type !== 'anchor:ready' || data.channel !== channel) return
          sendSession()
        }
        window.addEventListener('message', onMessage)
        return () => window.removeEventListener('message', onMessage)
      }, [channel])

      return h(
        'div',
        { style: { display: 'flex', flexDirection: 'column', height: '100%', minHeight: 0 } },
        h(
          'div',
          { style: S.bar },
          h('button', { type: 'button', style: S.tab, onClick: onBack }, '← 返回'),
          h('b', null, title || '详情'),
          h('span', { style: { flex: 1 } }),
          h(Link, { path: url, style: S.small }, '新窗口打开'),
        ),
        h('iframe', {
          ref: iframeRef,
          title: title || '锚点详情',
          src,
          onLoad: sendSession,
          allow: 'clipboard-read; clipboard-write',
          style: {
            flex: '1 1 auto',
            width: '100%',
            minHeight: '70vh',
            border: 0,
            background: 'transparent',
          },
        }),
      )
    }

    function WorkView({ workId, onBack, onRetry }) {
      const [board, setBoard] = useState(null)
      const [chapters, setChapters] = useState([])
      const [selected, setSelected] = useState('')
      const [chapter, setChapter] = useState(null)
      const [title, setTitle] = useState('')
      const [draft, setDraft] = useState('')
      const [findings, setFindings] = useState([])
      const [message, setMessage] = useState('')
      const [error, setError] = useState('')
      const [busy, setBusy] = useState('')
      const [newTitle, setNewTitle] = useState('')
      const [newBody, setNewBody] = useState('')
      const [newOpen, setNewOpen] = useState(false)
      const [reload, setReload] = useState(0)

      useEffect(() => {
        let alive = true
        setError('')
        Promise.all([api(`works/${workId}`), api(`works/${workId}/chapters`)])
          .then(([b, c]) => {
            if (!alive) return
            setBoard(b)
            const items = c.items || []
            setChapters(items)
            if (!selected && items.length) setSelected(items[0].id)
          })
          .catch((err) => {
            if (!alive) return
            setError(err.code === 'login' ? 'login' : err.message)
          })
        return () => {
          alive = false
        }
      }, [workId, reload])

      useEffect(() => {
        if (!selected) {
          setChapter(null)
          setTitle('')
          setDraft('')
          setFindings([])
          return
        }
        let alive = true
        setBusy('load')
        api(`works/${workId}/chapters/${selected}`)
          .then((ch) => {
            if (!alive) return
            setChapter(ch)
            setTitle(ch.title || '')
            setDraft(ch.body || '')
            setFindings(ch.findings || [])
          })
          .catch((err) => {
            if (!alive) return
            setError(err.code === 'login' ? 'login' : err.message)
          })
          .finally(() => {
            if (alive) setBusy('')
          })
        return () => {
          alive = false
        }
      }, [selected, workId, reload])

      const retry = () => {
        setError('')
        setReload((n) => n + 1)
        if (onRetry) onRetry()
      }

      const save = async () => {
        if (!chapter || busy) return
        setBusy('save')
        setMessage('')
        try {
          const out = await api(`works/${workId}/chapters/${chapter.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ title, body: draft }),
          })
          setChapter(out)
          setTitle(out.title || '')
          setDraft(out.body || '')
          setMessage(`已保存 · ${out.wordCount || 0} 字`)
          setReload((n) => n + 1)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const review = async () => {
        if (!chapter || busy) return
        setBusy('review')
        setMessage('审校中…')
        try {
          const out = await api(`works/${workId}/chapters/${chapter.id}/review`, { method: 'POST', body: '{}' })
          setFindings(out.findings || [])
          setMessage(`审完 · ${(out.summary && out.summary.total) || (out.findings || []).length} 条`)
          setReload((n) => n + 1)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const createChapter = async () => {
        if (busy) return
        if (!newBody.trim()) {
          setMessage('正文不能为空')
          return
        }
        setBusy('create')
        setMessage('')
        try {
          const out = await api(`works/${workId}/chapters`, {
            method: 'POST',
            body: JSON.stringify({ title: newTitle || undefined, body: newBody }),
          })
          setNewTitle('')
          setNewBody('')
          setNewOpen(false)
          setSelected(out.id)
          setReload((n) => n + 1)
          setMessage(`第 ${out.number || ''} 章已保存，接着点「审这一章」`)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      if (error === 'login') {
        return h(
          'div',
          null,
          h('div', { style: S.bar }, h('button', { type: 'button', style: S.tab, onClick: onBack }, '← 作品')),
          h(Login, { onRetry: retry }),
        )
      }

      const work = board && board.work
      return h(
        'div',
        null,
        h(
          'div',
          { style: S.bar },
          h('button', { type: 'button', style: S.tab, onClick: onBack }, '← 作品'),
          h('b', null, work ? work.title : '作品'),
          h('span', { style: { flex: 1 } }),
          h(Link, { path: `/me/works/${encodeURIComponent(workId)}`, style: S.small }, '打开站点'),
        ),
        error
          ? h(
              'div',
              { style: S.empty },
              h('p', null, `读取失败：${error}`),
              h('button', { type: 'button', style: S.ghost, onClick: retry }, '重试'),
            )
          : null,
        !error && !chapters.length
          ? h(
              'div',
              { style: S.section },
              h('h3', { style: S.heading }, '先写第一章'),
              h('p', { style: S.hint }, '保存后点「审这一章」，锚点会按设定给原文证据。'),
              h('input', {
                style: S.input,
                value: newTitle,
                placeholder: '章标题（可空）',
                onChange: (e) => setNewTitle(e.target.value),
              }),
              h('textarea', {
                style: { ...S.textarea, marginTop: 8 },
                value: newBody,
                placeholder: '把第一章正文贴进来',
                onChange: (e) => setNewBody(e.target.value),
              }),
              h(
                'div',
                { style: S.actions },
                h('button', { type: 'button', style: S.btn, disabled: busy === 'create', onClick: createChapter }, busy === 'create' ? '保存中…' : '保存第一章'),
                h(Link, { path: `/me/works/${encodeURIComponent(workId)}`, style: S.ghost }, '在站点打开'),
              ),
              message ? h('p', { style: S.hint }, message) : null,
            )
          : null,
        !error && chapters.length
          ? h(
              'div',
              null,
              h(
                'div',
                null,
                h(
                  'div',
                  { style: { ...S.actions, justifyContent: 'space-between', marginBottom: 6 } },
                  h('span', { style: S.meta }, `${chapters.length} 章`),
                  h(
                    'button',
                    { type: 'button', style: S.ghost, disabled: busy === 'create', onClick: () => setNewOpen((open) => !open) },
                    newOpen ? '收起新建' : '新建下一章',
                  ),
                ),
                newOpen
                  ? h(
                      'div',
                      { style: S.section },
                      h('h3', { style: S.heading }, `新建第 ${chapters.length + 1} 章`),
                      h('p', { style: S.hint }, '先把正文贴进来，保存后再点「审这一章」。'),
                      h('input', {
                        style: S.input,
                        value: newTitle,
                        placeholder: '章标题（可空）',
                        onChange: (e) => setNewTitle(e.target.value),
                      }),
                      h('textarea', {
                        style: { ...S.textarea, marginTop: 8 },
                        value: newBody,
                        placeholder: '把这一章正文贴进来',
                        onChange: (e) => setNewBody(e.target.value),
                      }),
                      h(
                        'div',
                        { style: S.actions },
                        h(
                          'button',
                          { type: 'button', style: S.btn, disabled: busy === 'create', onClick: createChapter },
                          busy === 'create' ? '保存中…' : '保存这一章',
                        ),
                      ),
                    )
                  : null,
                chapters.map((ch) =>
                  h(
                    'button',
                    {
                      key: ch.id,
                      type: 'button',
                      style: selected === ch.id ? { ...S.chapter, ...S.chapterOn } : S.chapter,
                      onClick: () => {
                        setSelected(ch.id)
                        setMessage('')
                      },
                    },
                    h('span', null, `${String(ch.number).padStart(2, '0')} ${ch.title || ''}`),
                    h('span', { style: S.meta }, `${ch.wordCount || 0} 字${ch.needsReview ? ' · 待审' : ''}`),
                  ),
                ),
              ),
              chapter
                ? h(
                    'div',
                    { style: S.section },
                    h('h3', { style: S.heading }, `第 ${chapter.number} 章`),
                    h('input', { style: S.input, value: title, placeholder: '章标题', onChange: (e) => setTitle(e.target.value) }),
                    h('textarea', {
                      style: { ...S.textarea, marginTop: 8 },
                      value: draft,
                      placeholder: '正文',
                      onChange: (e) => setDraft(e.target.value),
                    }),
                    h(
                      'div',
                      { style: S.actions },
                      h('button', { type: 'button', style: S.btn, disabled: busy === 'save', onClick: save }, busy === 'save' ? '保存中…' : '保存这一章'),
                      h('button', { type: 'button', style: S.ghost, disabled: busy === 'review', onClick: review }, busy === 'review' ? '审校中…' : '审这一章'),
                      h(Link, { path: `/me/works/${encodeURIComponent(workId)}`, style: S.ghost }, '在站点打开'),
                    ),
                    message ? h('p', { style: S.hint }, message) : null,
                    h('h3', { style: { ...S.heading, marginTop: 14 } }, `审校结论${findings.length ? ` · ${findings.length} 条` : ''}`),
                    h(Findings, { items: findings }),
                  )
                : h('div', { style: S.empty }, busy === 'load' ? '读取章节…' : '选一章开始。'),
            )
          : null,
      )
    }

    function Workbench({ workId, onBack, onRetry }) {
      const [ctx, setCtx] = useState(null)
      const [tab, setTab] = useState('global')
      const [selected, setSelected] = useState('')
      const [plannedNo, setPlannedNo] = useState(0)
      const [chapter, setChapter] = useState(null)
      const [title, setTitle] = useState('')
      const [draft, setDraft] = useState('')
      const [findings, setFindings] = useState([])
      const [message, setMessage] = useState('')
      const [error, setError] = useState('')
      const [busy, setBusy] = useState('')
      const [mode, setMode] = useState('edit')
      const [newOpen, setNewOpen] = useState(false)
      const [newTitle, setNewTitle] = useState('')
      const [newBody, setNewBody] = useState('')
      const [newNumber, setNewNumber] = useState(0)
      const [newBeat, setNewBeat] = useState(null)
      const [outlineDraft, setOutlineDraft] = useState('')
      const [outlineEditing, setOutlineEditing] = useState(false)
      const [outlineSubTab, setOutlineSubTab] = useState('master')
      const [volumeEdit, setVolumeEdit] = useState(null)
      const [globalTarget, setGlobalTarget] = useState('0')
      const [globalMin, setGlobalMin] = useState('2000')
      const [globalMax, setGlobalMax] = useState('3000')
      const [globalPov, setGlobalPov] = useState('第三人称')
      const [globalEditing, setGlobalEditing] = useState(false)
      const [characterEditId, setCharacterEditId] = useState('')
      const [characterDraft, setCharacterDraft] = useState(null)
      const [charactersExpanded, setCharactersExpanded] = useState(false)
      const [reload, setReload] = useState(0)

      useEffect(() => {
        setOutlineSubTab('master')
      }, [workId])

      useEffect(() => {
        let alive = true
        setError('')
        api(`works/${workId}/context`)
          .then((data) => {
            if (!alive) return
            setCtx(data)
            setOutlineDraft(data.outline?.outline || '')
            setGlobalTarget(String(data.work?.targetWords || 0))
            setGlobalMin(String(data.work?.chapterWordsMin || 2000))
            setGlobalMax(String(data.work?.chapterWordsMax || 3000))
            setGlobalPov(data.work?.pov || '第三人称')
            setGlobalEditing(false)
            const items = data.chapters || []
            setSelected((prev) => (items.some((item) => item.id === prev) ? prev : items[0]?.id || ''))
          })
          .catch((err) => {
            if (alive) setError(err.code === 'login' ? 'login' : err.message)
          })
        return () => {
          alive = false
        }
      }, [workId, reload])

      useEffect(() => {
        if (!selected) {
          setChapter(null)
          setTitle('')
          setDraft('')
          setFindings([])
          return
        }
        let alive = true
        setBusy('load')
        api(`works/${workId}/chapters/${selected}`)
          .then((data) => {
            if (!alive) return
            setChapter(data)
            setTitle(data.title || '')
            setDraft(data.body || '')
            setFindings(data.findings || [])
            setMode('edit')
          })
          .catch((err) => {
            if (alive) setError(err.code === 'login' ? 'login' : err.message)
          })
          .finally(() => {
            if (alive) setBusy('')
          })
        return () => {
          alive = false
        }
      }, [selected, workId, reload])

      const retry = () => {
        setError('')
        setReload((n) => n + 1)
        if (onRetry) onRetry()
      }

      const save = async () => {
        if (!chapter || busy) return
        setBusy('save')
        setMessage('')
        try {
          const out = await api(`works/${workId}/chapters/${chapter.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ title, body: draft }),
          })
          setChapter(out)
          setTitle(out.title || '')
          setDraft(out.body || '')
          setFindings([])
          setMessage(`已保存 · ${fmtNum(out.wordCount)} 字；旧结论已作废，接着点「审这一章」`)
          setReload((n) => n + 1)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const review = async () => {
        if (!chapter || busy) return
        setBusy('review')
        setMessage('审校中…')
        try {
          const out = await api(`works/${workId}/chapters/${chapter.id}/review`, { method: 'POST', body: '{}' })
          setFindings(out.findings || [])
          setMessage(`审完 · ${(out.summary && out.summary.total) || (out.findings || []).length} 条`)
          setReload((n) => n + 1)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const createChapter = async () => {
        if (busy) return
        if (!newBody.trim()) {
          setMessage('正文不能为空')
          return
        }
        setBusy('create')
        setMessage('')
        try {
          const payload = { title: newTitle || undefined, body: newBody }
          if (newNumber) payload.number = newNumber
          const out = await api(`works/${workId}/chapters`, {
            method: 'POST',
            body: JSON.stringify(payload),
          })
          setNewTitle('')
          setNewBody('')
          setNewNumber(0)
          setNewBeat(null)
          setNewOpen(false)
          setSelected(out.id)
          setTab('chapters')
          setReload((n) => n + 1)
          setMessage(`第 ${out.number || ''} 章已保存，接着点「审这一章」`)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const saveBeat = async (goal, summary) => {
        if (!current) return
        setBusy('beat')
        setMessage('')
        try {
          await api(`works/${workId}/beats`, {
            method: 'POST',
            body: JSON.stringify({
              id: currentBeat?.id || undefined,
              chapterNo: current.number,
              title: title || current.title || '',
              summary,
              goal,
              settingIds: currentBeat?.settingIds || [],
            }),
          })
          setMessage('本章细纲已保存')
          setReload((n) => n + 1)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const saveStageSettings = async (stage, settingIds) => {
        if (!stage?.id) return
        setBusy('stage-settings')
        setMessage('')
        try {
          await api(`works/${workId}/beats`, {
            method: 'POST',
            body: JSON.stringify({
              id: stage.id,
              chapterNo: stage.chapterNo,
              chapterFrom: stage.chapterFrom,
              chapterTo: stage.chapterTo,
              title: stage.title,
              summary: stage.summary,
              goal: stage.goal,
              settingIds,
              volumeId: stage.volumeId,
              sort: stage.sort,
            }),
          })
          setMessage('阶段关联设定已保存')
          setReload((n) => n + 1)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const saveBrief = async (payload) => {
        if (!currentNo) return
        setBusy('brief')
        setMessage('')
        try {
          await api(`works/${workId}/briefs/${currentNo}`, {
            method: 'PUT',
            body: JSON.stringify(payload),
          })
          setMessage('本章大纲已保存')
          setReload((n) => n + 1)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const saveGlobal = async () => {
        setBusy('global')
        setMessage('')
        try {
          await api(`works/${workId}`, {
            method: 'PATCH',
            body: JSON.stringify({
              targetWords: Number(globalTarget) || 0,
              chapterWordsMin: Number(globalMin) || 2000,
              chapterWordsMax: Number(globalMax) || 3000,
              pov: globalPov || '第三人称',
            }),
          })
          setMessage('作品全局设定已保存')
          setGlobalEditing(false)
          setReload((n) => n + 1)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const openCharacterEditor = (item) => {
        setCharacterEditId(item.id)
        setCharacterDraft({
          name: item.name || '',
          role: item.role || '',
          importance: item.importance || '',
          oneLine: item.oneLine || '',
          goal: item.goal || '',
          motivation: item.motivation || '',
          need: item.need || '',
          wound: item.wound || '',
          fear: item.fear || '',
          lie: item.lie || '',
          pressureChoice: item.pressureChoice || '',
          flaw: item.flaw || '',
          appearance: item.appearance || '',
          signatureAction: item.signatureAction || '',
          voice: item.voice || '',
          secret: item.secret || '',
          quotes: (item.quotes || []).join('\n'),
          relations: (item.relations || [])
            .map((relation) => [relation?.name || '', relation?.what || ''].filter(Boolean).join('｜'))
            .filter(Boolean)
            .join('\n'),
          hideFromAi: Boolean(item.hideFromAi),
          status: item.status || 'active',
          firstChapter: String(item.firstChapter || 0),
        })
      }

      const saveCharacter = async () => {
        const draft = characterDraft
        if (!characterEditId || !draft) return
        if (!String(draft.name || '').trim()) {
          setMessage('人物名字不能空着')
          return
        }
        setBusy(`char:${characterEditId}`)
        setMessage('')
        try {
          await api(`works/${workId}/characters/${encodeURIComponent(characterEditId)}`, {
            method: 'PATCH',
            body: JSON.stringify({
              name: draft.name,
              role: draft.role,
              importance: draft.importance,
              oneLine: draft.oneLine,
              goal: draft.goal,
              motivation: draft.motivation,
              need: draft.need,
              wound: draft.wound,
              fear: draft.fear,
              lie: draft.lie,
              pressureChoice: draft.pressureChoice,
              flaw: draft.flaw,
              appearance: draft.appearance,
              signatureAction: draft.signatureAction,
              voice: draft.voice,
              secret: draft.secret,
              quotes: draft.quotes
                .split(/\n+/)
                .map((line) => line.trim())
                .filter(Boolean),
              relations: draft.relations
                .split(/\n+/)
                .map((line) => {
                  const [name, ...rest] = line.split(/[｜|]/)
                  return { name: name.trim(), what: rest.join('｜').trim() }
                })
                .filter((relation) => relation.name),
              hideFromAi: Boolean(draft.hideFromAi),
              status: draft.status,
              firstChapter: Number(draft.firstChapter) || 0,
            }),
          })
          setCharacterEditId('')
          setCharacterDraft(null)
          setMessage('人物卡已保存')
          setReload((n) => n + 1)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const resolveForeshadow = async (id) => {
        if (!currentNo) return
        setBusy(`fs:${id}`)
        setMessage('')
        try {
          await api(`works/${workId}/foreshadows/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            body: JSON.stringify({ status: 'paid', paidChapter: currentNo }),
          })
          setMessage('伏笔已标记为本章回收')
          setReload((n) => n + 1)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const saveVolumeOne = async (payload) => {
        setBusy('volume')
        setMessage('')
        try {
          await api(`works/${workId}/volumes`, {
            method: 'POST',
            body: JSON.stringify(payload),
          })
          setMessage('卷纲已保存')
          setVolumeEdit(null)
          setReload((n) => n + 1)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const bootstrapBriefs = async () => {
        setBusy('bootstrap')
        setMessage('')
        try {
          const out = await api(`works/${workId}/briefs/bootstrap`, { method: 'POST', body: '{}' })
          setMessage(`已补章节大纲框架 ${out.created} 章${out.skipped ? `，跳过 ${out.skipped} 章` : ''}`)
          setReload((n) => n + 1)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const rollingBriefs = async () => {
        setBusy('rolling')
        setMessage('正在生成滚动 5 章细纲…')
        try {
          const out = await api(`works/${workId}/briefs/rolling`, {
            method: 'POST',
            body: JSON.stringify({ count: 5 }),
          })
          setMessage(
            `滚动细纲已就绪：第 ${out.startChapterNo}–${out.startChapterNo + out.count - 1} 章${out.provider === 'local' ? '（本地框架）' : ''}`,
          )
          setReload((n) => n + 1)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const saveOutlineText = async () => {
        setBusy('outline')
        setMessage('')
        try {
          await api(`works/${workId}/outline`, {
            method: 'PUT',
            body: JSON.stringify({ outline: outlineDraft }),
          })
          setOutlineEditing(false)
          setMessage('全书规划已保存')
          setReload((n) => n + 1)
        } catch (err) {
          if (err.code === 'login') setError('login')
          else setMessage(err.message)
        } finally {
          setBusy('')
        }
      }

      const chapters = ctx?.chapters || []
      const settings = ctx?.settings || []
      const outline = ctx?.outline || { outline: '', volumes: [], beats: [], stats: {} }
      const characters = ctx?.characters || []
      const foreshadows = ctx?.foreshadows || { items: [], alerts: {} }
      const inspirations = ctx?.inspirations || []
      const materials = ctx?.materials || { total: 0, relevant: [], items: [] }
      const current = chapters.find((item) => item.id === selected) || null
      const briefs = ctx?.briefs || []
      const briefStats = ctx?.briefStats || { total: 0, withBrief: 0, ready: 0, missing: 0 }
      const currentNo = current?.number || plannedNo
      const currentBeat =
        (current?.beat && current.beat.id ? current.beat : null) ||
        outline.beats.find((beat) => beat.chapterNo === plannedNo) ||
        null
      const currentVolume = current?.volume || null
      const currentStage =
        (currentNo &&
          (outline.beats.find(
            (beat) =>
              beat.chapterFrom &&
              currentNo >= Number(beat.chapterFrom) &&
              currentNo <= Number(beat.chapterTo || beat.chapterFrom),
          ) ||
            outline.beats.find((beat) => Number(beat.chapterNo) === currentNo))) ||
        null
      const currentBrief = currentNo ? briefs.find((brief) => brief.chapterNo === currentNo) || null : null
      const previousBrief = currentNo ? briefs.find((brief) => brief.chapterNo === currentNo - 1) || null : null
      const nextBrief = currentNo ? briefs.find((brief) => brief.chapterNo === currentNo + 1) || null : null
      const writtenInRange = chapters.filter((item) => {
        const range = briefRange(briefs.find((brief) => brief.chapterNo === item.number), ctx?.work)
        return item.wordCount >= range.min && item.wordCount <= range.max
      }).length
      const liveWords = countWords(draft)
      const maxNo = chapters.reduce((max, item) => Math.max(max, Number(item.number) || 0), 0)
      const nextNo = maxNo + 1
      const nextBeat = outline.beats.find((beat) => Number(beat.chapterNo) === nextNo && !beat.written) || null

      const openNew = () => {
        if (!newOpen) {
          const planned = briefs.find((brief) => brief.chapterNo === nextNo) || null
          setNewNumber(nextNo)
          setNewBeat(nextBeat)
          setNewTitle(planned?.title || nextBeat?.title || '')
          setNewBody('')
        }
        setNewOpen((open) => !open)
      }

      const startFromBeat = (beat) => {
        setTab('chapters')
        setNewOpen(true)
        setNewNumber(Number(beat.chapterNo) || 0)
        setNewBeat(beat)
        setNewTitle(beat.title || '')
        setNewBody('')
        setMessage('')
      }

      const selectChapter = (id) => {
        setTab('chapters')
        setPlannedNo(0)
        setSelected(id)
        setMessage('')
      }

      const selectPlanned = (chapterNo) => {
        setTab('chapters')
        setSelected('')
        setPlannedNo(chapterNo)
        setMessage('')
      }

      const renderNewChapter = () => {
        const no = newNumber || nextNo
        const planned = briefs.find((brief) => brief.chapterNo === no) || null
        const range = briefRange(planned, ctx?.work)
        const plannedGoal = planned?.goal || newBeat?.goal || ''
        const plannedSummary = planned?.summary || newBeat?.summary || ''
        return h(
          'div',
          { style: S.card },
          h('h3', { style: S.heading }, `新建第 ${no} 章${planned ? ' · 已有章节大纲' : ''}`),
          h('p', { style: S.cardMeta }, `目标字数 ${fmtNum(range.min)}–${fmtNum(range.max)} 字`),
          planned || newBeat
            ? h(
                'div',
                { style: { ...S.card, marginTop: 0, background: 'rgba(127,127,127,.04)' } },
                h('div', { style: S.cardTitle }, planned ? '来自本章大纲' : '来自大纲'),
                h('p', { style: { margin: '5px 0 0', fontSize: 12 } }, plannedGoal || '这条细纲还没写目标。'),
                plannedSummary ? h('p', { style: S.cardMeta }, plannedSummary) : null,
                planned
                  ? h(
                      'p',
                      { style: S.cardMeta },
                      `${(planned.scenes || []).length} 场 · ${(planned.requiredSettingIds || []).length} 条必引设定`,
                    )
                  : null,
              )
            : h('p', { style: S.hint }, '这一章还没有章节大纲；先建大纲，再写正文。'),
          h('input', {
            style: { ...S.input, marginTop: 8 },
            value: newTitle,
            placeholder: '章标题（可空）',
            onChange: (e) => setNewTitle(e.target.value),
          }),
          h('textarea', {
            style: { ...S.textarea, minHeight: 360, marginTop: 8 },
            value: newBody,
            placeholder: '把这一章正文贴进来',
            onChange: (e) => setNewBody(e.target.value),
          }),
          h(
            'div',
            { style: S.actions },
            h(
              'button',
              { type: 'button', style: S.btn, disabled: busy === 'create', onClick: createChapter },
              busy === 'create' ? '保存中…' : '保存这一章',
            ),
            h('span', { style: S.hint }, `当前 ${fmtNum(countWords(newBody))} 字`),
            h('button', { type: 'button', style: S.ghost, onClick: () => setNewOpen(false) }, '取消'),
          ),
        )
      }

      const renderChapterEditor = () => {
        if (!current && !plannedNo) {
          return h('div', { style: S.emptyCard }, busy === 'load' ? '读取章节…' : '左边选一章开始。')
        }
        if (!current && plannedNo) {
          const plannedBeat = {
            chapterNo: plannedNo,
            title: currentBrief?.title || currentBeat?.title || `第 ${plannedNo} 章`,
            goal: currentBrief?.goal || currentBeat?.goal || '',
            summary: currentBrief?.summary || currentBeat?.summary || '',
            settingIds: currentBrief?.requiredSettingIds || currentBeat?.settingIds || [],
          }
          return h(
            'div',
            null,
            h('h3', { style: S.heading }, `第 ${plannedNo} 章 · 计划中`),
            h('p', { style: S.hint }, '这一章还没建正文；先把本章大纲写清楚，再按大纲开写。'),
            h(StagePanel, {
              stage: currentStage,
              volume: currentVolume,
              settings,
              busy,
              onSaveSettings: saveStageSettings,
            }),
            h(BriefPanel, {
              chapter: { number: plannedNo, title: plannedBeat.title, wordCount: 0 },
              beat: plannedBeat,
              brief: currentBrief,
              work: ctx?.work,
              settings,
              materials: materials.items,
              draft: '',
              previousBrief,
              nextBrief,
              busy,
              onSave: saveBrief,
            }),
            h(
              'div',
              { style: S.actions },
              h('button', { type: 'button', style: S.btn, onClick: () => startFromBeat(plannedBeat) }, '按大纲写这一章'),
            ),
          )
        }
        if (!chapter) return h('div', { style: S.emptyCard }, busy === 'load' ? '读取章节…' : '这一章还没有正文。')
        const range = briefRange(currentBrief, ctx?.work)
        const rangePct = Math.max(0, Math.min(100, Math.round((liveWords / range.max) * 100)))
        const rangeHint =
          liveWords < range.min
            ? `偏短 ${fmtNum(range.min - liveWords)} 字`
            : liveWords > range.max
              ? `偏长 ${fmtNum(liveWords - range.max)} 字`
              : '在区间'
        return h(
          'div',
          null,
          h(
            'div',
            { style: S.cardHead },
            h(
              'h3',
              { style: { ...S.heading, margin: 0 } },
              `第 ${chapter.number} 章${currentVolume ? ` · 第${cnNum(currentVolume.idx)}卷 ${currentVolume.title || ''}` : ''}`,
            ),
            h('span', { style: S.cardMeta }, `已存 ${fmtNum(chapter.wordCount)} 字 · 当前 ${fmtNum(liveWords)} 字 · 目标 ${fmtNum(range.min)}–${fmtNum(range.max)} 字`),
          ),
          h('input', {
            style: { ...S.input, marginTop: 8 },
            value: title,
            placeholder: '章标题',
            onChange: (e) => setTitle(e.target.value),
          }),
          h(
            'div',
            { style: S.toolbar },
            h(
              'button',
              { type: 'button', style: mode === 'edit' ? S.btn : S.ghost, onClick: () => setMode('edit') },
              '编辑',
            ),
            h(
              'button',
              { type: 'button', style: mode === 'preview' ? S.btn : S.ghost, onClick: () => setMode('preview') },
              '预览',
            ),
            h(
              'button',
              {
                type: 'button',
                style: S.ghost,
                onClick: () => {
                  setDraft((current) => formatNovelBody(current))
                  setMode('edit')
                },
              },
              '一键排版',
            ),
            h(
              'button',
              { type: 'button', style: S.btn, disabled: busy === 'save', onClick: save },
              busy === 'save' ? '保存中…' : '保存这一章',
            ),
            h(
              'button',
              { type: 'button', style: S.ghost, disabled: busy === 'review', onClick: review },
              busy === 'review' ? '审校中…' : '审这一章',
            ),
            h(Link, { path: `/me/works/${encodeURIComponent(workId)}`, style: S.ghost }, '在站点打开'),
          ),
          h(
            'div',
            { style: { marginTop: 4 } },
            h(
              'div',
              { style: S.cardMeta },
              `字数区间：${rangeHint} · ${fmtNum(liveWords)} / ${fmtNum(range.min)}–${fmtNum(range.max)} 字`,
            ),
            h('div', { style: S.rangeBar }, h('div', { style: { ...S.rangeFill, width: `${rangePct}%` } })),
          ),
          message ? h('p', { style: S.hint }, message) : null,
          h(StagePanel, {
            stage: currentStage,
            volume: currentVolume,
            settings,
            busy,
            onSaveSettings: saveStageSettings,
          }),
          h(BriefPanel, {
            chapter: current,
            beat: currentBeat,
            brief: currentBrief,
            work: ctx?.work,
            settings,
            materials: materials.items,
            draft,
            previousBrief,
            nextBrief,
            busy,
            onSave: saveBrief,
          }),
          h(
            'div',
            { style: S.editorGrid },
            h(
              'div',
              null,
              mode === 'preview'
                ? h(
                    'div',
                    { style: S.preview },
                    paragraphs(draft).length
                      ? paragraphs(draft).map((part, index) => h('p', { key: index, style: { margin: '0 0 1em' } }, part))
                      : h('p', { style: S.hint }, '正文还是空的。'),
                  )
                : h('textarea', {
                    style: S.manuscript,
                    value: draft,
                    placeholder: '正文',
                    onChange: (e) => setDraft(e.target.value),
                  }),
              h(
                'h3',
                { style: { ...S.heading, marginTop: 14 } },
                `审校结论${findings.length ? ` · ${findings.length} 条` : ''}`,
              ),
              h(Findings, { items: findings }),
            ),
            h(
              'div',
              null,
              h(ForeshadowPanel, {
                items: foreshadows.items || [],
                chapterNo: currentNo,
                busy,
                onResolve: resolveForeshadow,
              }),
              h(PackPanel, { pack: ctx?.pack }),
              h(
                'div',
                { style: S.card },
                h(
                  'div',
                  { style: S.cardHead },
                  h('div', { style: S.cardTitle }, '素材'),
                  h('span', { style: S.cardMeta }, `本书相关 ${materials.relevant.length} · 素材箱 ${materials.total}`),
                ),
                materials.relevant.length
                  ? materials.relevant.slice(0, 6).map((item) =>
                      h(
                        'div',
                        { key: item.id, style: { marginTop: 7, fontSize: 12 } },
                        h('b', null, item.title),
                        h('div', { style: S.cardMeta }, item.summary || ''),
                        item.constraints ? h('div', { style: S.constraint }, item.constraints) : null,
                      ),
                    )
                  : h('p', { style: S.hint }, '这本书还没有专属素材；下面列出素材箱最近几条，去「素材」页可看全部。'),
                materials.items.slice(0, 3).map((item) =>
                  h(
                    'div',
                    { key: `box-${item.id}`, style: { marginTop: 7, fontSize: 12 } },
                    h('b', null, item.title),
                    h('span', { style: S.cardMeta }, ` · ${item.catName || ''}`),
                    h('div', { style: S.cardMeta }, item.summary || ''),
                  ),
                ),
              ),
            ),
          ),
        )
      }

      const renderChapters = () => {
        const plannedBriefs = briefs
          .filter((brief) => !chapters.some((chapter) => chapter.number === brief.chapterNo))
          .sort((a, b) => a.chapterNo - b.chapterNo)
        const chapterRow = (item) => {
          const brief = briefs.find((row) => row.chapterNo === item.number) || null
          return h(
            'button',
            {
              key: item.id,
              type: 'button',
              style: selected === item.id ? { ...S.chapter, ...S.chapterOn } : S.chapter,
              onClick: () => selectChapter(item.id),
            },
            h(
              'span',
              { style: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 } },
              h('span', null, `${String(item.number).padStart(2, '0')} ${item.title || ''}`),
              h(
                'span',
                null,
                h(
                  'span',
                  { style: { ...S.chip, ...(brief?.status === 'ready' ? {} : S.dangerChip) } },
                  brief ? (brief.status === 'ready' ? '大纲就绪' : '大纲草稿') : '缺大纲',
                ),
                item.hardFindings
                  ? h('span', { style: { ...S.chip, ...S.dangerChip } }, `硬冲突 ${item.hardFindings}`)
                  : item.needsReview
                    ? h('span', { style: S.chip }, '待审')
                    : item.findings
                      ? h('span', { style: S.chip }, `${item.findings} 条结论`)
                      : null,
              ),
            ),
          )
        }
        const plannedRow = (brief) => {
          return h(
            'button',
            {
              key: `plan-${brief.chapterNo}`,
              type: 'button',
              style: plannedNo === brief.chapterNo ? { ...S.chapter, ...S.chapterOn } : S.chapter,
              onClick: () => selectPlanned(brief.chapterNo),
            },
            h(
              'span',
              { style: { display: 'flex', flexDirection: 'column', gap: 2, minWidth: 0 } },
              h('span', null, `${String(brief.chapterNo).padStart(2, '0')} ${brief.title || ''}`),
              h(
                'span',
                null,
                h('span', { style: S.chip }, '计划中'),
                h(
                  'span',
                  { style: { ...S.chip, ...(brief.status === 'ready' ? {} : S.dangerChip) } },
                  brief.status === 'ready' ? '大纲就绪' : '大纲草稿',
                ),
              ),
            ),
          )
        }
        const rows = [
          ...chapters.map((item) => ({ no: Number(item.number) || 0, node: chapterRow(item) })),
          ...plannedBriefs.map((brief) => ({ no: brief.chapterNo, node: plannedRow(brief) })),
        ].sort((a, b) => a.no - b.no)
        const volumeFor = (no) =>
          (outline.volumes || []).find(
            (volume) =>
              volume.chapterFrom &&
              volume.chapterTo &&
              no >= Number(volume.chapterFrom) &&
              no <= Number(volume.chapterTo),
          ) || null
        const groups = []
        for (const row of rows) {
          const volume = volumeFor(row.no)
          const key = volume?.id || 'unassigned'
          let group = groups.find((item) => item.key === key)
          if (!group) {
            group = { key, volume, rows: [] }
            groups.push(group)
          }
          group.rows.push(row)
        }
        return h(
          'div',
          { style: S.split },
          h(
            'div',
            { style: S.listCol },
            h(
              'div',
              { style: S.listHead },
              h('b', null, `${chapters.length} 章 · 大纲 ${briefStats.ready}/${briefStats.total || chapters.length}`),
              h(
                'div',
                { style: { display: 'flex', gap: 4, flexWrap: 'wrap', justifyContent: 'flex-end' } },
                h('button', { type: 'button', style: S.ghost, onClick: openNew }, newOpen ? '收起新建' : '新建下一章'),
                briefStats.missing
                  ? h(
                      'button',
                      { type: 'button', style: S.ghost, disabled: busy === 'bootstrap', onClick: bootstrapBriefs },
                      busy === 'bootstrap' ? '补框架…' : '补章节大纲',
                    )
                  : null,
                h(
                  'button',
                  { type: 'button', style: S.ghost, disabled: busy === 'rolling', onClick: rollingBriefs },
                  busy === 'rolling' ? '生成中…' : '滚动5章细纲',
                ),
              ),
            ),
            groups.map((group) =>
              h(
                'div',
                { key: group.key },
                h(
                  'div',
                  {
                    style: {
                      padding: '8px 10px',
                      borderBottom: '1px solid rgba(127,127,127,.18)',
                      background: 'rgba(127,127,127,.06)',
                      fontWeight: 600,
                    },
                  },
                  group.volume
                    ? `第${cnNum(group.volume.idx)}卷：${group.volume.title || '未命名'}`
                    : '未分卷',
                  group.volume
                    ? h(
                        'span',
                        { style: { ...S.cardMeta, marginLeft: 8, fontWeight: 400 } },
                        `第 ${group.volume.chapterFrom}–${group.volume.chapterTo} 章`,
                      )
                    : null,
                ),
                group.rows.map((row) => row.node),
              ),
            ),
            !chapters.length && !plannedBriefs.length
              ? h('div', { style: S.emptyCard }, '还没有章节或细纲。点「滚动5章细纲」先立计划。')
              : null,
          ),
          h('div', { style: S.mainCol }, newOpen ? renderNewChapter() : renderChapterEditor()),
        )
      }

      const renderGlobal = () => {
        const rangeMin = Number(globalMin) || Number(work.chapterWordsMin) || 2000
        const rangeMax = Number(globalMax) || Number(work.chapterWordsMax) || 3000
        const configured = Boolean(
          Number(work.chapterWordsMin) && Number(work.chapterWordsMax) && String(work.pov || '').trim(),
        )
        return h(
          'div',
          null,
          globalEditing || !configured ? h(
            'div',
            { style: S.card },
            h(
              'div',
              { style: S.cardHead },
              h('div', { style: S.cardTitle }, '作品全局'),
              h('span', { style: S.cardMeta }, '影响全书写作与审稿'),
            ),
            h(
              'div',
              { style: S.briefGrid },
              h(
                'label',
                { style: S.cardMeta },
                '目标总字数',
                h('input', {
                  style: S.input,
                  type: 'number',
                  min: 0,
                  step: 10000,
                  value: globalTarget,
                  onChange: (e) => setGlobalTarget(e.target.value),
                }),
              ),
              h(
                'label',
                { style: S.cardMeta },
                '叙事人称',
                h('input', {
                  style: S.input,
                  value: globalPov,
                  placeholder: '第三人称 / 第一人称',
                  onChange: (e) => setGlobalPov(e.target.value),
                }),
              ),
              h(
                'label',
                { style: S.cardMeta },
                '每章字数下限',
                h('input', {
                  style: S.input,
                  type: 'number',
                  min: 200,
                  max: 20000,
                  step: 100,
                  value: globalMin,
                  onChange: (e) => setGlobalMin(e.target.value),
                }),
              ),
              h(
                'label',
                { style: S.cardMeta },
                '每章字数上限',
                h('input', {
                  style: S.input,
                  type: 'number',
                  min: 200,
                  max: 20000,
                  step: 100,
                  value: globalMax,
                  onChange: (e) => setGlobalMax(e.target.value),
                }),
              ),
            ),
            h(
              'div',
              { style: { ...S.actions, justifyContent: 'flex-start' } },
              h(
                'button',
                { type: 'button', style: S.btn, disabled: busy === 'global', onClick: saveGlobal },
                busy === 'global' ? '保存中…' : '保存全局设定',
              ),
              configured
                ? h(
                    'button',
                    { type: 'button', style: S.ghost, onClick: () => setGlobalEditing(false) },
                    '取消修改',
                  )
                : null,
              h('span', { style: S.hint }, `写作按每章 ${fmtNum(rangeMin)}–${fmtNum(rangeMax)} 字执行；细纲预算也按这个区间核对。`),
            ),
          ) : null,
          h(
            'div',
            { style: S.card },
            h(
              'div',
              { style: S.cardHead },
              h('div', { style: S.cardTitle }, '全书统计'),
              h('span', { style: S.cardMeta }, '只读'),
            ),
            h(
              'div',
              { style: S.workStats },
              h('span', null, `设定 ${ctx.stats.settings}`),
              h('span', null, `章节 ${ctx.stats.chapters}`),
              h('span', null, `字数 ${fmtNum(ctx.stats.words)}`),
              h('span', null, `大纲 ${briefStats.ready}/${briefStats.total || chapters.length}`),
              h('span', null, `字数区间 ${writtenInRange}/${chapters.length}`),
              h('span', null, `审过 ${ctx.stats.review.reviewed || 0}`),
              ctx.stats.review.hard
                ? h('span', { style: { fontWeight: 600 } }, `硬冲突 ${ctx.stats.review.hard}`)
                : null,
              ctx.stats.review.suspicious ? h('span', null, `疑似 ${ctx.stats.review.suspicious}`) : null,
              ctx.pack ? h('span', null, `来源包：${ctx.pack.name}`) : null,
            ),
          ),
          h(
            'div',
            { style: S.card },
            h(
              'div',
              { style: S.cardHead },
              h('div', { style: S.cardTitle }, '写作口径'),
              configured && !globalEditing
                ? h(
                    'button',
                    { type: 'button', style: S.ghost, onClick: () => setGlobalEditing(true) },
                    '修改',
                  )
                : null,
            ),
            h(
              'p',
              { style: { margin: '6px 0 0', fontSize: 12 } },
              `目标总字数 ${Number(work.targetWords) ? `${fmtNum(work.targetWords)} 字` : '未设'} · 每章 ${fmtNum(rangeMin)}–${fmtNum(rangeMax)} 字 · ${globalPov || '第三人称'}`,
            ),
            h('p', { style: S.cardMeta }, '章节任务书、滚动细纲和正文生成都读这里；单章不再单独设字数区间或人称。'),
            ctx.pack
              ? h('p', { style: S.cardMeta }, `来源设定包：${ctx.pack.name} · ${ctx.pack.matchedCards}/${ctx.pack.totalCards} 张已进书`)
              : null,
          ),
        )
      }

      const renderOutline = () => {
        const volumes = outline.volumes || []
        const beats = outline.beats || []
        const briefByNo = new Map(briefs.map((brief) => [brief.chapterNo, brief]))
        const titleWithoutRange = (value) =>
          String(value || '').replace(/^\s*\d+(?:\s*[-–—~至]\s*\d+)?\s*/, '').trim()
        const stageItemsFor = (volume) =>
          beats.filter(
            (beat) =>
              beat.volumeId === volume.id &&
              Number(beat.chapterFrom) !== Number(beat.chapterTo) &&
              (beat.goal || beat.summary || beat.title),
          )
        const chapterItemsFor = (volume) => {
          const map = new Map()
          for (const beat of beats) {
            if (beat.volumeId !== volume.id) continue
            const from = Number(beat.chapterFrom) || Number(beat.chapterNo) || 0
            const to = Number(beat.chapterTo) || from
            if (!from || from !== to) continue
            if (!(beat.goal || beat.summary || beat.title)) continue
            map.set(from, { no: from, title: beat.title, brief: briefByNo.get(from) || null, beat })
          }
          for (const brief of briefs) {
            if (brief.chapterNo < Number(volume.chapterFrom) || brief.chapterNo > Number(volume.chapterTo)) continue
            if (!(brief.outline || brief.goal || brief.summary)) continue
            const existing = map.get(brief.chapterNo)
            if (existing) {
              existing.brief = brief
              existing.title = existing.title || brief.title
            } else {
              map.set(brief.chapterNo, { no: brief.chapterNo, title: brief.title, brief, beat: null })
            }
          }
          return [...map.values()].sort((a, b) => a.no - b.no)
        }
        const renderStage = (beat) =>
          h(
            'div',
            {
              key: beat.id || `stage-${beat.chapterFrom}-${beat.title}`,
              style: { ...S.card, marginTop: 0, background: 'transparent', border: 0, borderTop: `1px solid ${T.line}`, borderRadius: 0, padding: '10px 0' },
            },
            h(
              'div',
              { style: S.cardHead },
              h('b', null, `阶段纲领 · 第 ${beat.chapterFrom}–${beat.chapterTo} 章 · ${titleWithoutRange(beat.title) || '阶段大纲'}`),
              (beat.settingIds || []).length ? h('span', { style: S.cardMeta }, `${beat.settingIds.length} 条设定`) : null,
            ),
            beat.goal ? h('p', { style: { margin: '6px 0 0', fontSize: 12 } }, beat.goal) : null,
            beat.summary ? h('p', { style: S.cardMeta }, beat.summary) : null,
            (beat.settingIds || []).length
              ? h(
                  'div',
                  { style: { marginTop: 4 } },
                  beat.settingIds
                    .map((id) => settings.find((item) => item.id === id || item.settingId === id))
                    .filter(Boolean)
                    .map((item) => h('span', { key: item.id, style: S.chip }, item.title)),
                )
              : null,
          )
        const renderChapter = (item) =>
          h(
            'div',
            {
              key: `chapter-${item.no}`,
              style: { ...S.card, marginTop: 0, background: 'transparent', border: 0, borderTop: `1px solid ${T.line}`, borderRadius: 0, padding: '10px 0' },
            },
            h(
              'div',
              { style: S.cardHead },
              h('b', null, `${String(item.no).padStart(2, '0')} ${titleWithoutRange(item.title) || `第 ${item.no} 章`}`),
              h('span', { style: S.chip }, '细纲'),
            ),
            item.brief?.outline
              ? h('p', { style: { margin: '6px 0 0', fontSize: 12 } }, item.brief.outline)
              : (item.brief?.goal || item.beat?.goal)
                ? h('p', { style: { margin: '6px 0 0', fontSize: 12 } }, item.brief?.goal || item.beat?.goal)
                : null,
            item.brief?.summary
              ? h('p', { style: S.cardMeta }, item.brief.summary)
              : item.beat?.summary
                ? h('p', { style: S.cardMeta }, item.beat.summary)
                : null,
          )
        const requestedSub = outlineSubTab || 'master'
        const requestedVolume = requestedSub.startsWith('vol:')
          ? volumes.find((volume) => `vol:${volume.id}` === requestedSub)
          : null
        const sub = requestedVolume ? requestedSub : requestedSub === 'volumes' ? 'volumes' : 'master'
        const activeVolume = requestedVolume || volumes[0] || null
        const subTabs = [
          ['master', '总纲'],
          ['volumes', '分卷纲领'],
          ...volumes.map((volume) => [`vol:${volume.id}`, `${cnNum(volume.idx)}卷`]),
        ]
        const subNav = h(
          'div',
          {
            style: {
              display: 'flex',
              gap: 18,
              overflowX: 'auto',
              borderBottom: `1px solid ${T.line}`,
              marginBottom: 12,
            },
          },
          subTabs.map(([key, label]) =>
            h(
              'button',
              {
                key,
                type: 'button',
                style: sub === key ? { ...S.workTab, ...S.workTabOn } : S.workTab,
                onClick: () => setOutlineSubTab(key),
              },
              label,
            ),
          ),
        )
        const settingsForVolume = (volume) =>
          (volume.settingIds || [])
            .map((id) => settings.find((item) => item.id === id || item.settingId === id))
            .filter(Boolean)
        const masterBody = h(
          'details',
          { style: S.card, open: true },
          h(
            'summary',
            { style: { cursor: 'pointer', padding: '10px 12px', fontWeight: 600 } },
            '全书规划',
          ),
          h(
            'div',
            { style: { padding: '0 12px 12px' } },
            outlineEditing
              ? h(
                  'div',
                  null,
                  h('textarea', {
                    style: { ...S.textarea, minHeight: 220, marginTop: 8 },
                    value: outlineDraft,
                    placeholder: '全书要往哪里走、三幕怎么分、结局是什么',
                    onChange: (e) => setOutlineDraft(e.target.value),
                  }),
                  h(
                    'div',
                    { style: S.actions },
                    h(
                      'button',
                      { type: 'button', style: S.btn, disabled: busy === 'outline', onClick: saveOutlineText },
                      busy === 'outline' ? '保存中…' : '保存规划',
                    ),
                    h(
                      'button',
                      { type: 'button', style: S.ghost, onClick: () => setOutlineEditing(false) },
                      '取消',
                    ),
                  ),
                )
              : h(
                  'div',
                  null,
                  h(
                    'p',
                    { style: { margin: '6px 0 0', fontSize: 13, lineHeight: 1.85, whiteSpace: 'pre-wrap' } },
                    outline.outline || '还没有全书规划。',
                  ),
                  h(
                    'div',
                    { style: S.actions },
                    h(
                      'button',
                      { type: 'button', style: S.ghost, onClick: () => setOutlineEditing(true) },
                      '编辑全书规划',
                    ),
                  ),
                ),
          ),
        )
        const renderVolumeSummary = (volume) => {
          const stageItems = stageItemsFor(volume)
          const chapterItems = chapterItemsFor(volume)
          const resolvedSettings = settingsForVolume(volume)
          const hasVolumeOutline = Boolean(volume.summary || volume.theme || volume.powerLine || volume.cityLine)
          const isEditing = volumeEdit?.id === volume.id
          return h(
            'details',
            {
              key: volume.id,
              open: Number(volume.idx) === 1 || isEditing,
              style: {
                ...S.card,
                background: 'transparent',
                border: 0,
                borderTop: `1px solid ${T.lineStrong}`,
                borderRadius: 0,
                padding: 0,
              },
            },
            h(
              'summary',
              {
                style: {
                  cursor: 'pointer',
                  padding: '10px 12px',
                  display: 'flex',
                  gap: 8,
                  alignItems: 'baseline',
                  flexWrap: 'wrap',
                  fontFamily: T.serif,
                  fontSize: 16,
                  fontWeight: 500,
                },
              },
              h('span', null, `第${cnNum(volume.idx)}卷：${volume.title || '未命名'}`),
              h('span', { style: { ...S.cardMeta, fontWeight: 400 } }, `第 ${volume.chapterFrom}–${volume.chapterTo} 章`),
              stageItems.length ? h('span', { style: S.chip }, `${stageItems.length} 阶段`) : null,
              chapterItems.length ? h('span', { style: S.chip }, `${chapterItems.length} 细纲`) : null,
              resolvedSettings.length ? h('span', { style: S.chip }, `${resolvedSettings.length} 条设定`) : null,
            ),
            h(
              'div',
              { style: { padding: '0 12px 12px' } },
              h(
                'div',
                { style: { ...S.actions, justifyContent: 'flex-start', marginTop: 0 } },
                h(
                  'button',
                  { type: 'button', style: S.ghost, onClick: () => setOutlineSubTab(`vol:${volume.id}`) },
                  '看本卷细纲',
                ),
                h(
                  'button',
                  { type: 'button', style: S.ghost, onClick: () => setVolumeEdit(isEditing ? null : volume) },
                  isEditing ? '收起卷纲' : '编辑卷纲',
                ),
              ),
              isEditing
                ? h(VolumeEditorPanel, {
                    volume,
                    index: volume.idx,
                    settings,
                    busy,
                    onSave: saveVolumeOne,
                    startOpen: true,
                  })
                : null,
              hasVolumeOutline
                ? h(
                    'div',
                    { style: { marginTop: 8 } },
                    h('div', { style: { ...S.cardMeta, fontWeight: 600 } }, '卷纲'),
                    volume.summary
                      ? h('p', { style: { margin: '6px 0 0', fontSize: 13, whiteSpace: 'pre-wrap' } }, volume.summary)
                      : null,
                    volume.theme ? h('p', { style: S.cardMeta }, `主题：${volume.theme}`) : null,
                    volume.powerLine ? h('p', { style: S.cardMeta }, `力量线：${volume.powerLine}`) : null,
                    volume.cityLine ? h('p', { style: S.cardMeta }, `城池线：${volume.cityLine}`) : null,
                  )
                : h('p', { style: S.hint }, '这一卷还没有写卷纲。'),
              resolvedSettings.length
                ? h(
                    'div',
                    { style: { marginTop: 8 } },
                    h('div', { style: { ...S.cardMeta, fontWeight: 600 } }, '本卷关联设定'),
                    resolvedSettings.map((item) => h('span', { key: item.id, style: S.chip }, item.title)),
                  )
                : null,
            ),
          )
        }
        const renderVolumeDetail = (volume) => {
          const stageItems = stageItemsFor(volume)
          const chapterItems = chapterItemsFor(volume)
          const stageGroups = stageItems.map((stage) => ({
            stage,
            chapters: chapterItems.filter(
              (item) => item.no >= Number(stage.chapterFrom) && item.no <= Number(stage.chapterTo),
            ),
          }))
          const stagedNos = new Set(
            stageGroups.flatMap((group) => group.chapters.map((item) => item.no)),
          )
          const leftover = chapterItems.filter((item) => !stagedNos.has(item.no))
          const isEditing = volumeEdit?.id === volume.id
          return h(
            'div',
            { key: volume.id },
            h(
              'div',
              { style: S.cardHead },
              h(
                'div',
                null,
                h(
                  'b',
                  { style: { fontFamily: T.serif, fontSize: 18, fontWeight: 500 } },
                  `第${cnNum(volume.idx)}卷：${volume.title || '未命名'}`,
                ),
                h(
                  'span',
                  { style: { ...S.cardMeta, marginLeft: 8 } },
                  `第 ${volume.chapterFrom}–${volume.chapterTo} 章 · 阶段 ${stageItems.length} · 逐章 ${chapterItems.length}`,
                ),
              ),
              h(
                'div',
                { style: { display: 'flex', gap: 4 } },
                h(
                  'button',
                  { type: 'button', style: S.ghost, onClick: () => setOutlineSubTab('volumes') },
                  '回分卷纲领',
                ),
                h(
                  'button',
                  { type: 'button', style: S.ghost, onClick: () => setVolumeEdit(isEditing ? null : volume) },
                  isEditing ? '收起卷纲' : '编辑卷纲',
                ),
              ),
            ),
            isEditing
              ? h(VolumeEditorPanel, {
                  volume,
                  index: volume.idx,
                  settings,
                  busy,
                  onSave: saveVolumeOne,
                  startOpen: true,
                })
              : null,
            stageGroups.length
              ? stageGroups.map((group) =>
                  h(
                    'div',
                    { key: group.stage.id || `stage-${group.stage.chapterFrom}` },
                    renderStage(group.stage),
                    h(
                      'details',
                      { open: true, style: { marginTop: 4 } },
                      h(
                        'summary',
                        { style: { cursor: 'pointer', fontSize: 12, color: 'inherit', opacity: 0.62 } },
                        `本阶段细纲 · ${group.chapters.length} 章`,
                      ),
                      group.chapters.length
                        ? group.chapters.map(renderChapter)
                        : h('p', { style: S.hint }, '这一阶段还没有逐章细纲。'),
                    ),
                  ),
                )
              : chapterItems.length
                ? h('div', { style: { marginTop: 14 } }, chapterItems.map(renderChapter))
                : h('p', { style: S.hint }, '这一卷还没有逐章细纲。'),
            leftover.length
              ? h(
                  'div',
                  { style: { marginTop: 14 } },
                  h('div', { style: { ...S.cardMeta, fontWeight: 600 } }, '未归阶段'),
                  leftover.map(renderChapter),
                )
              : null,
          )
        }
        const volumesBody = volumes.length
          ? volumes.map(renderVolumeSummary)
          : h('div', { style: S.emptyCard }, '还没有卷纲。先建一卷，再写阶段大纲和章级细纲。')
        const volumeBody = activeVolume
          ? renderVolumeDetail(activeVolume)
          : h('div', { style: S.emptyCard }, '还没有卷。先去「分卷纲领」加一卷。')
        return h(
          'div',
          null,
          subNav,
          sub === 'master' ? masterBody : sub === 'volumes' ? volumesBody : volumeBody,
        )
      }

      const renderCharacterEditor = (item) => {
        const draft = characterDraft || {}
        const set = (key) => (event) =>
          setCharacterDraft((current) => ({ ...current, [key]: event.target.value }))
        const input = (label, key, placeholder = '') =>
          h(
            'label',
            { style: S.cardMeta },
            label,
            h('input', {
              style: { ...S.input, marginTop: 4 },
              value: draft[key] || '',
              placeholder,
              onChange: set(key),
            }),
          )
        const area = (label, key, minHeight = 48) =>
          h(
            'label',
            { style: { ...S.cardMeta, ...S.briefWide } },
            label,
            h('textarea', {
              style: { ...S.textarea, minHeight, marginTop: 4 },
              value: draft[key] || '',
              onChange: set(key),
            }),
          )
        return h(
          'div',
          null,
          h(
            'div',
            { style: S.briefGrid },
            input('名字', 'name'),
            input('身份', 'role', '主角 / 重要配角 / 盟友 / 反派'),
            h(
              'label',
              { style: S.cardMeta },
              '重要性',
              h(
                'select',
                {
                  style: { ...S.input, marginTop: 4 },
                  value: draft.importance || '',
                  onChange: set('importance'),
                },
                [
                  ['lead', '主角'],
                  ['major', '重要角色'],
                  ['supporting', '配角'],
                  ['functional', '功能角色'],
                ].map(([value, label]) => h('option', { key: value, value }, label)),
              ),
            ),
            area('一句话记住他', 'oneLine', 42),
            area('想要什么 / 为什么非要不可', 'goal', 56),
            area('真正需要什么', 'need', 48),
            area('哪件事造成伤口', 'wound', 56),
            input('最怕什么', 'fear'),
            area('两难时怎么选（压力选择）', 'pressureChoice', 56),
            area('缺陷', 'flaw', 46),
            area('信念 / 谎言', 'lie', 46),
            area('长相与辨识特征', 'appearance', 56),
            input('标志动作 / 习惯', 'signatureAction'),
            input('怎么说话', 'voice'),
            area('关系（一行一个：名字｜关系或债）', 'relations', 70),
            area('秘密', 'secret', 56),
            input('状态', 'status', 'active / dead'),
            input('首次出场章', 'firstChapter', '0'),
          ),
          h(
            'label',
            { style: { ...S.cardMeta, display: 'block', marginTop: 8 } },
            '人物语录（一行一句）',
            h('textarea', {
              style: { ...S.textarea, minHeight: 90, marginTop: 4 },
              value: draft.quotes || '',
              onChange: set('quotes'),
            }),
          ),
          h(
            'label',
            { style: { display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, fontSize: 12 } },
            h('input', {
              type: 'checkbox',
              checked: Boolean(draft.hideFromAi),
              onChange: (event) =>
                setCharacterDraft((current) => ({ ...current, hideFromAi: event.target.checked })),
            }),
            '不喂给模型',
          ),
          h(
            'div',
            { style: { ...S.actions, justifyContent: 'flex-start' } },
            h(
              'button',
              { type: 'button', style: S.btn, disabled: busy === `char:${item.id}`, onClick: saveCharacter },
              busy === `char:${item.id}` ? '保存中…' : '保存人物卡',
            ),
            h(
              'button',
              {
                type: 'button',
                style: S.ghost,
                onClick: () => {
                  setCharacterEditId('')
                  setCharacterDraft(null)
                },
              },
              '取消',
            ),
          ),
        )
      }

      const renderCharacters = () => {
        if (!characters.length) {
          return h(
            'div',
            { style: S.emptyCard },
            h('p', null, '这本书还没有人物卡。'),
            h(Link, { path: `/me/works/${encodeURIComponent(workId)}`, style: S.ghost }, '去站点建人物'),
          )
        }
        const shown = charactersExpanded ? characters : characters.slice(0, 12)
        return h(
          'div',
          null,
          shown.map((item) => {
          const quotes = (Array.isArray(item.quotes) ? item.quotes : [])
            .map((quote) => (typeof quote === 'string' ? quote : quote?.text || ''))
            .filter(Boolean)
          const relations = (Array.isArray(item.relations) ? item.relations : [])
            .map((relation) => {
              if (typeof relation === 'string') return relation
              const name = relation?.name || relation?.title || ''
              const what = relation?.what || ''
              return [name, what].filter(Boolean).join('：')
            })
            .filter(Boolean)
          const want = charJoin(item.goal, item.motivation ? `因为${item.motivation}` : '')
          const woundFear = charJoin(item.wound, charFear(item.fear))
          const flawLie = charJoin(item.flaw, charBelief(item.lie))
          const rows = [
            ['想要', want],
            ['需要', item.need],
            ['伤口与恐惧', woundFear],
            ['缺陷与信念', flawLie],
            ['压力选择', item.pressureChoice],
            ['长相', item.appearance],
            ['标志动作', item.signatureAction],
            ['怎么说话', item.voice],
            ['关系', relations.join('；')],
            ['秘密', item.secret ? `${item.hideFromAi ? '（不喂模型）' : ''}${item.secret}` : ''],
          ]
            .map(([label, value]) => [label, typeof value === 'string' ? value : String(value ?? '')])
            .filter(([, value]) => value)
          const editing = characterEditId === item.id
          return h(
            'div',
            { key: item.id, style: S.card },
            h(
              'div',
              { style: S.cardHead },
              h(
                'div',
                null,
                h('b', null, item.name),
                h('span', { style: S.chip }, item.role || '未设角色'),
                item.importanceLabel && item.importanceLabel !== item.role
                  ? h('span', { style: S.chip }, item.importanceLabel)
                  : null,
              ),
              h(
                'div',
                { style: { display: 'flex', gap: 6, alignItems: 'center' } },
                h('span', { style: S.cardMeta }, item.hideFromAi ? '不喂模型' : '可喂模型'),
                editing
                  ? h('span', { style: S.chip }, '编辑中')
                  : h(
                      'button',
                      { type: 'button', style: S.ghost, onClick: () => openCharacterEditor(item) },
                      '编辑人物',
                    ),
              ),
            ),
            editing ? renderCharacterEditor(item) : h(
              'div',
              { style: { display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'flex-start', marginTop: 8 } },
              h(
                'div',
                { style: { flex: '1 1 300px', minWidth: 0 } },
                item.oneLine ? h('p', { style: { margin: '0 0 8px', fontSize: 12 } }, item.oneLine) : null,
                rows.length
                  ? h(
                      'div',
                      {
                        style: {
                          display: 'grid',
                          gridTemplateColumns: '5.2em minmax(0, 1fr)',
                          gap: '4px 10px',
                          fontSize: 12,
                        },
                      },
                      rows.flatMap(([label, value], rowIndex) => [
                        h('span', { key: `label-${rowIndex}-${label}`, style: S.cardMeta }, label),
                        h('span', { key: `value-${rowIndex}-${label}`, style: { minWidth: 0 } }, value),
                      ]),
                    )
                  : h('p', { style: S.hint }, '还没有写角色设定。'),
              ),
              h(
                'div',
                {
                  style: {
                    flex: '1 1 240px',
                    minWidth: 0,
                    padding: '10px 12px',
                    borderRadius: 8,
                    background: 'rgba(127,127,127,.055)',
                  },
                },
                h('div', { style: { ...S.cardMeta, fontWeight: 600, marginBottom: 6 } }, '人物语录'),
                quotes.length
                  ? h(
                      'div',
                      null,
                      quotes.map((quote, index) =>
                        h(
                          'p',
                          {
                            key: `quote-${index}`,
                            style: {
                              margin: '0 0 8px',
                              fontFamily: '"Songti SC", "Noto Serif CJK SC", serif',
                              fontSize: 13,
                              lineHeight: 1.7,
                            },
                          },
                          `“${quote}”`,
                        ),
                      ),
                    )
                  : h('p', { style: S.hint }, '还没有语录。点「编辑人物」补充。'),
              ),
            ),
            )
          }),
          characters.length > 12
            ? h(
                'button',
                {
                  type: 'button',
                  style: { ...S.ghost, marginTop: 10 },
                  onClick: () => setCharactersExpanded((value) => !value),
                },
                charactersExpanded ? '收起人物卡' : `显示全部 ${characters.length} 人`,
              )
            : null,
        )
      }

      const renderForeshadows = () => {
        if (!foreshadows.items.length) {
          return h('div', { style: S.emptyCard }, '这本书还没有伏笔。')
        }
        return foreshadows.items.map((item) =>
          h(
            'div',
            { key: item.id, style: S.card },
            h(
              'div',
              { style: S.cardHead },
              h('div', null, h('b', null, item.title), h('span', { style: S.chip }, item.kindLabel || item.kind)),
              h('span', { style: S.cardMeta }, item.overdue ? '到期未还' : item.paidButMissing ? '标记已还但章节缺失' : item.status),
            ),
            h('p', { style: S.cardMeta }, `埋于第 ${item.plantedChapter || '？'} 章 · 应还第 ${item.dueChapter || '？'} 章${item.paidChapter ? ` · 已还第 ${item.paidChapter} 章` : ''}`),
            item.note ? h('p', { style: { margin: '6px 0 0', fontSize: 12 } }, item.note) : null,
          ),
        )
      }

      const renderMaterials = () =>
        h(
          'div',
          null,
          h(
            'div',
            { style: S.card },
            h('div', { style: S.cardHead }, h('div', { style: S.cardTitle }, '备用剧情'), h('span', { style: S.cardMeta }, `${inspirations.length} 条`)),
            inspirations.length
              ? inspirations.slice(0, 20).map((item) =>
                  h(
                    'div',
                    { key: item.id, style: { marginTop: 7, fontSize: 12 } },
                    h('b', null, item.title),
                    h('span', { style: S.chip }, item.used ? `已用在第 ${item.chapterNo} 章` : item.kindLabel || '灵感'),
                    item.body ? h('p', { style: S.cardMeta }, item.body.slice(0, 180)) : null,
                  ),
                )
              : h('p', { style: S.hint }, '还没有灵感。想了一半的桥段、台词、反转，可以先记到站点。'),
          ),
          h(
            'div',
            { style: S.card },
            h('div', { style: S.cardHead }, h('div', { style: S.cardTitle }, '我的素材'), h('span', { style: S.cardMeta }, `全站 ${materials.total} 条`)),
            materials.relevant.length
              ? h(
                  'div',
                  null,
                  h('p', { style: S.cardMeta }, `本书相关 ${materials.relevant.length} 条`),
                  materials.relevant.slice(0, 20).map((item) =>
                    h(
                      'div',
                      { key: item.id, style: { marginTop: 7, fontSize: 12 } },
                      h('b', null, item.title),
                      h('p', { style: S.cardMeta }, item.summary || ''),
                      item.constraints ? h('div', { style: S.constraint }, item.constraints) : null,
                    ),
                  ),
                )
              : h('p', { style: S.hint }, '这本书还没有专属素材；下面先显示素材箱。'),
            h(
              'div',
              { style: { marginTop: 8 } },
              materials.items.slice(0, 20).map((item) =>
                h(
                  'div',
                  { key: item.id, style: { marginTop: 6, fontSize: 12 } },
                  h('b', null, item.title),
                  h('span', { style: S.cardMeta }, ` · ${item.catName || ''}`),
                  h('p', { style: S.cardMeta }, item.summary || ''),
                ),
              ),
            ),
            h(Link, { path: '/me/materials', style: { ...S.small, display: 'inline-block', marginTop: 8 } }, '管理素材'),
          ),
        )

      const renderSettings = () => {
        const groups = (ctx?.groups || [])
          .map((group) => ({
            ...group,
            categories: group.categories.filter((category) => category.items?.length),
          }))
          .filter((group) => group.categories.length)
        if (!groups.length) return h('div', { style: S.emptyCard }, '这本书还没有设定。先从设定包取用，或去站点补一条。')
        return h(
          'div',
          null,
          h(PackPanel, { pack: ctx?.pack }),
          groups.map((group) =>
            h(
              'div',
              { key: group.name, style: S.card },
              h('div', { style: S.cardHead }, h('div', { style: S.cardTitle }, group.name), h('span', { style: S.cardMeta }, `${group.categories.reduce((n, c) => n + c.items.length, 0)} 条`)),
              group.categories.map((category) =>
                h(
                  'div',
                  { key: category.id, style: { marginTop: 8 } },
                  h('div', { style: S.cardMeta }, category.name),
                  category.items.map((item) =>
                    h(
                      'div',
                      { key: item.id, style: { ...S.card, marginTop: 6 } },
                      h(
                        'div',
                        { style: S.cardHead },
                        h('div', null, h('b', null, item.title), item.sourceStatus && item.sourceStatus !== 'published' ? h('span', { style: S.chip }, '来源已下架') : null),
                        item.settingId ? h(Link, { path: `/card/${encodeURIComponent(item.settingId)}`, style: S.small }, '原卡') : null,
                      ),
                      item.summary ? h('p', { style: { margin: '5px 0 0', fontSize: 12 } }, item.summary) : null,
                      item.rules ? h('p', { style: S.cardMeta }, item.rules.slice(0, 260) + (item.rules.length > 260 ? '…' : '')) : null,
                      item.cost ? h('p', { style: S.cardMeta }, `代价：${item.cost}`) : null,
                      item.failure ? h('p', { style: S.cardMeta }, `失效：${item.failure}`) : null,
                      item.constraints ? h('div', { style: S.constraint }, item.constraints) : null,
                      (item.tags || []).length ? h('div', { style: { marginTop: 4 } }, item.tags.map((tag) => h('span', { key: tag, style: S.chip }, tag))) : null,
                    ),
                  ),
                ),
              ),
            ),
          ),
        )
      }

      if (error === 'login') {
        return h(
          'div',
          null,
          h('div', { style: S.bar }, h('button', { type: 'button', style: S.tab, onClick: onBack }, '← 作品')),
          h(Login, { onRetry: retry }),
        )
      }

      if (!ctx) {
        return h(
          'div',
          null,
          h('div', { style: S.bar }, h('button', { type: 'button', style: S.tab, onClick: onBack }, '← 作品'), h('b', null, '读取作品…')),
          error ? h('div', { style: S.empty }, h('p', null, `读取失败：${error}`), h('button', { type: 'button', style: S.ghost, onClick: retry }, '重试')) : null,
        )
      }

      const work = ctx.work
      const tabs = [
        ['global', '作品全局', 0],
        ['chapters', '正文', chapters.length],
        ['outline', '大纲', outline.stats?.planned || outline.stats?.loose || 0],
        ['characters', '人物', characters.length],
        ['foreshadows', '伏笔', foreshadows.alerts?.openCount || 0],
        ['materials', '素材', inspirations.length],
        ['settings', '设定', settings.length],
      ]

      return h(
        'div',
        null,
        h(
          'div',
          { style: S.workHead },
          h(
            'div',
            { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
            h('button', { type: 'button', style: S.tab, onClick: onBack }, '← 作品'),
            h(
              'b',
              { style: { fontFamily: T.serif, fontSize: 20, fontWeight: 500, lineHeight: 1.35 } },
              work.title,
            ),
            h('span', { style: { flex: 1 } }),
            h(Link, { path: `/me/works/${encodeURIComponent(workId)}`, style: S.small }, '打开站点'),
          ),
          h(
            'div',
            { style: S.cardMeta },
            `${work.genre || '未设题材'} · 每章 ${fmtNum(work.chapterWordsMin)}–${fmtNum(work.chapterWordsMax)} 字 · ${work.pov || '第三人称'}`,
          ),
        ),
        h(
          'div',
          { style: S.workTabs },
          tabs.map(([key, label, count]) =>
            h(
              'button',
              {
                key,
                type: 'button',
                style: tab === key ? { ...S.workTab, ...S.workTabOn } : S.workTab,
                onClick: () => setTab(key),
              },
              `${label} ${count ? `(${count})` : ''}`,
            ),
          ),
        ),
        error ? h('p', { style: S.hint }, error) : null,
        tab === 'global'
          ? renderGlobal()
          : tab === 'chapters'
          ? renderChapters()
          : tab === 'outline'
            ? renderOutline()
            : tab === 'characters'
              ? renderCharacters()
              : tab === 'foreshadows'
                ? renderForeshadows()
                : tab === 'materials'
                  ? renderMaterials()
                  : renderSettings(),
      )
    }

    function Panel() {
      const [view, setView] = useState('home')
      const [workId, setWorkId] = useState('')
      const [detail, setDetail] = useState(null)
      const [searchInput, setSearchInput] = useState('')
      const [searchQuery, setSearchQuery] = useState('')
      const [auth, setAuth] = useState({ loading: true, authenticated: false, account: null })
      const [authTick, setAuthTick] = useState(0)
      const [dataTick, setDataTick] = useState(0)

      useEffect(() => {
        let alive = true
        setAuth((current) => ({ ...current, loading: true }))
        api('auth/me')
          .then((data) => {
            if (!alive) return
            if (!data.authenticated) setSession('')
            setAuth({
              loading: false,
              authenticated: Boolean(data.authenticated),
              anonymous: Boolean(data.anonymous),
              account: data.account || null,
            })
          })
          .catch((error) => {
            if (alive) setAuth({ loading: false, authenticated: false, account: null, error: error.message })
          })
        return () => {
          alive = false
        }
      }, [authTick])

      const retry = () => {
        setAuthTick((n) => n + 1)
        setDataTick((n) => n + 1)
      }
      const go = (next) => {
        setView(next)
        setWorkId('')
        setDetail(null)
      }
      const openWork = (id) => {
        setWorkId(id)
        setDetail(null)
        setView('works')
      }
      const openDetail = (url, title) => {
        setDetail({ url, title: title || '详情' })
        setWorkId('')
      }
      const runSearch = (value) => {
        const q = String(value || '').trim()
        if (!q) return
        setSearchQuery(q)
        setView('search')
        setWorkId('')
        setDetail(null)
      }
      const active = workId ? 'works' : view
      if (auth.loading) return h('div', { style: S.empty }, '读取身份…')

      const body = () => {
        if (detail) {
          return h(EmbeddedPage, {
            key: `${detail.url}-${authTick}-${dataTick}`,
            url: detail.url,
            title: detail.title,
            onBack: () => setDetail(null),
          })
        }
        if (workId) return h(EmbeddedWork, { key: `${workId}-${authTick}-${dataTick}`, workId, onBack: () => setWorkId('') })
        if (view === 'home') return h(HomeView, { key: 'home', onGo: go })
        if (view === 'genres') return h(PacksView, { key: `genres-${dataTick}`, auth, onOpenWork: openWork, onOpenDetail: openDetail, onRetry: retry, tick: dataTick })
        if (view === 'cards') return h(CardsView, { key: `cards-${dataTick}`, onOpenDetail: openDetail, onRetry: retry, tick: dataTick })
        if (view.startsWith('set:')) {
          return h(SettingsGroupView, {
            key: `${view}-${dataTick}`,
            group: view.slice(4),
            onOpenDetail: openDetail,
            onRetry: retry,
            tick: dataTick,
          })
        }
        if (view === 'works') return h(WorksList, { key: `works-${authTick}-${dataTick}`, auth, onOpen: openWork, onGo: go, onRetry: retry, tick: dataTick })
        if (view === 'materials') {
          return h(MaterialsView, {
            key: `materials-${dataTick}`,
            auth,
            onRetry: retry,
            tick: dataTick,
            onOpenDetail: openDetail,
          })
        }
        if (view === 'clips') return h(ClipsView, { key: `clips-${dataTick}`, auth, onOpenDetail: openDetail, onRetry: retry, tick: dataTick })
        if (view === 'about') return h(AboutView, { key: 'about' })
        if (view === 'settings') {
          return h(SettingsView, {
            key: `settings-${authTick}`,
            auth,
            onRetry: retry,
            onOpenDetail: openDetail,
            onLoggedOut: () => {
              setAuth({ loading: false, authenticated: false, account: null })
              setView('home')
              setWorkId('')
              setAuthTick((n) => n + 1)
              setDataTick((n) => n + 1)
            },
          })
        }
        return h(SearchView, { key: `search-${searchQuery}-${dataTick}`, query: searchQuery, onOpenDetail: openDetail, onRetry: retry, tick: dataTick })
      }

      return h(
        'div',
        { style: { ...S.wrap, display: 'block' } },
        h('style', null, PLUGIN_CSS),
        h(
          'div',
          { className: 'anchor-plugin-shell' },
          h(
            'nav',
            { className: 'anchor-plugin-nav', 'aria-label': '锚点主菜单' },
            h(
              'button',
              {
                type: 'button',
                onClick: () => go('home'),
                style: {
                  display: 'flex', alignItems: 'center', gap: 10, width: '100%', textAlign: 'left',
                  border: 0, borderBottom: `1px solid ${T.line}`, background: 'transparent', color: 'inherit',
                  cursor: 'pointer', padding: '0 4px 12px', font: 'inherit',
                },
              },
              h(AnchorLogo, { size: 30 }),
              h(
                'span',
                { style: { display: 'block', minWidth: 0 } },
                h('b', { style: { display: 'block', fontFamily: T.serif, fontWeight: 600, fontSize: 18, lineHeight: 1.15, letterSpacing: '.1em' } }, '锚点'),
                h('em', { style: { display: 'block', marginTop: 3, fontStyle: 'normal', fontSize: 9.5, lineHeight: 1.25, opacity: 0.5, letterSpacing: '.08em', whiteSpace: 'nowrap' } }, 'ANCHOR · 小说设定字典'),
              ),
            ),
            h(
              'form',
              {
                style: { padding: '0 6px 8px' },
                onSubmit: (event) => {
                  event.preventDefault()
                  runSearch(searchInput)
                },
              },
              h('input', {
                style: P.navSearch,
                value: searchInput,
                placeholder: '检索设定、别名、标签…',
                onChange: (event) => setSearchInput(event.target.value),
              }),
            ),
            NAV_GROUPS.map((group) =>
              h(
                'div',
                { key: group.heading || 'home', className: 'anchor-plugin-navgroup', style: { marginTop: group.heading ? 14 : 8 } },
                group.heading
                  ? h('div', { className: 'anchor-plugin-navhead', style: { padding: '3px 9px', fontSize: 10.5, letterSpacing: '.08em', opacity: 0.48 } }, group.heading)
                  : null,
                group.items.map((item) =>
                  h(
                    'button',
                    {
                      key: item.key,
                      type: 'button',
                      className: `anchor-plugin-navlink${active === item.key ? ' is-on' : ''}`,
                      onClick: () => go(item.key),
                    },
                    h(NavIcon, { name: item.icon }),
                    h('span', null, item.label),
                  ),
                ),
              ),
            ),
          ),
          h(
            'div',
            { className: 'anchor-plugin-main' },
            auth.error ? h('div', { style: S.notice }, auth.error) : null,
            h('div', { style: S.body }, body()),
          ),
        ),
      )
    }

    function Shelf() {
      return h(Panel)
    }

    function apply(ctx) {
      const slots = ctx && ctx.slots
      if (!slots || typeof slots.inject !== 'function' || typeof slots.register !== 'function') {
        ctx.logger?.('anchor-panel')?.warn('slots 服务不可用，锚点入口未注册')
        return
      }
      try {
        slots.inject('sidebar.panellist', () =>
          slots.register({ name: 'sidebar.panellist', id: 'anchor-panel', order: 6, label: () => '锚点' }, Icon),
        )
        slots.inject('main', () => slots.register({ name: 'main', key: 'anchor-panel' }, Shelf))
      } catch (error) {
        ctx.logger?.('anchor-panel')?.warn(`注册失败：${error && error.message ? error.message : String(error)}`)
      }
    }

    module.exports = { apply, inject: ['slots'] }
    return module.exports
  },
})
