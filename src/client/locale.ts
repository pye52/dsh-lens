import React, { createContext, useContext } from 'react'

export const LENS_LOCALE_NS = 'dsh-lens'

export const SUPPORTED_LOCALES = ['zh', 'en', 'ja', 'es', 'fr', 'de', 'ru', 'pt'] as const

export type LensLocaleCode = (typeof SUPPORTED_LOCALES)[number]

const zh = {
  'settings.title': '图文增强',
  'settings.description': '自动将回复转为卡片、图表等，会额外消耗 Token。关闭不影响历史回复。',
  'settings.error': '保存失败，请重试。',
  'settings.promptMode': '提示强度',
  'settings.skillMode': '技能规格',
  'settings.mode.full': '标准',
  'settings.mode.minimal': '精简',
  'settings.mode.strict': '积极',
  'settings.mode.off': '关闭',
  'settings.skill.full': '完整',
  'settings.skill.compact': '精简',
  'settings.theme': '主题风格',
  'settings.theme.oxide': '暖橙 (Oxide)',
  'settings.theme.blue': '晴蓝 (Blue)',
  'settings.theme.neutral': '极简灰 (Neutral)',
  'file.preview': '预览',
  'file.download': '下载',
  'instructions.invalid': '请将 <lens> 和 </lens> 成对使用，不要嵌套。',
  'instructions.missing': '没有可更新的界面。请在标识外补充业务问题，先生成界面。',
  'instructions.failed': '界面未更新，请补充所需数据或明确要修改的内容后重试。',
  'card.showOriginal': '查看原始回复 ({count} 字)',
  'card.hideOriginal': '收起原始回复',
  'surface.invalid': '请检查填写的内容',
  'surface.timeout': '交互视图生成超时，已显示原始回复。',
  'surface.failed': '交互视图生成失败，已显示原始回复。',
  'surface.building': '正在构建交互视图…',
  'surface.drafting': '正在整理回复内容…',
  'surface.streaming': '正在流式完善组件…',
  'surface.submitFailed': '提交失败，请重试。',
  'surface.submitted': '✓ 已提交：{summary}',
  'surface.submittedEditable': '✓ 已提交：{summary}（修改可重新提交）',
  'surface.degraded': '此区块暂不可显示',
  'surface.summaryWithContext': '{label}（{pairs}）',
  'table.exportCsv': '导出 CSV',
  'table.exportJson': '导出 JSON',
  'table.copyCsv': '复制 CSV',
  'table.copyMd': '复制 Markdown',
  'table.copied': '已复制',
  'table.filterPlaceholder': '筛选表格…',
  'table.total': '合计',
  'table.fullscreen': '全屏查看',
  'table.close': '关闭',
  'chart.empty': '暂无图表数据',
  'quiz.check': '核对答案',
  'quiz.retry': '再试一次',
  'quiz.correct': '回答正确',
  'quiz.incorrect': '回答有误',
  'button.defaultLabel': '确认',
  'tabs.defaultLabel': '标签 {index}',
} satisfies Record<string, string>

export type LensLocaleKey = keyof typeof zh

const en = {
  'settings.title': 'Visual enhancements',
  'settings.description': 'Automatically converting replies into cards and charts uses extra tokens. Turning this off leaves past replies unchanged.',
  'settings.error': 'Could not save. Try again.',
  'settings.promptMode': 'Prompt mode',
  'settings.skillMode': 'Skill reference',
  'settings.mode.full': 'Standard',
  'settings.mode.minimal': 'Minimal',
  'settings.mode.strict': 'Strict',
  'settings.mode.off': 'Off',
  'settings.skill.full': 'Full',
  'settings.skill.compact': 'Compact',
  'settings.theme': 'Theme',
  'settings.theme.oxide': 'Oxide',
  'settings.theme.blue': 'Blue',
  'settings.theme.neutral': 'Neutral',
  'file.preview': 'Preview',
  'file.download': 'Download',
  'instructions.invalid': 'Use matching <lens> and </lens> tags without nesting.',
  'instructions.missing': 'No view to update. Add a request outside the tags to create one first.',
  'instructions.failed': 'View unchanged. Check the data and specify the changes, then retry.',
  'card.showOriginal': 'Show original ({count} chars)',
  'card.hideOriginal': 'Hide original',
  'surface.invalid': 'Check your input.',
  'surface.timeout': 'The interactive view timed out. Showing the original reply.',
  'surface.failed': 'The interactive view could not be created. Showing the original reply.',
  'surface.building': 'Building interactive view…',
  'surface.drafting': 'Drafting response…',
  'surface.streaming': 'Updating components…',
  'surface.submitFailed': 'Submission failed. Please try again.',
  'surface.submitted': '✓ Submitted: {summary}',
  'surface.submittedEditable': '✓ Submitted: {summary} (edit to resubmit)',
  'surface.degraded': 'This section could not be displayed',
  'surface.summaryWithContext': '{label} ({pairs})',
  'table.exportCsv': 'Export CSV',
  'table.exportJson': 'Export JSON',
  'table.copyCsv': 'Copy CSV',
  'table.copyMd': 'Copy Markdown',
  'table.copied': 'Copied',
  'table.filterPlaceholder': 'Filter rows…',
  'table.total': 'Total',
  'table.fullscreen': 'Fullscreen',
  'table.close': 'Close',
  'chart.empty': 'No chart data',
  'quiz.check': 'Check answer',
  'quiz.retry': 'Try again',
  'quiz.correct': 'Correct',
  'quiz.incorrect': 'Incorrect',
  'button.defaultLabel': 'Confirm',
  'tabs.defaultLabel': 'Tab {index}',
} satisfies Record<LensLocaleKey, string>

const ja = {
  'settings.title': '回答の自動整形',
  'settings.description': '回答をカードやグラフに自動変換すると、追加のトークンを消費します。オフにしても過去の回答は変わりません。',
  'settings.error': '保存できませんでした。もう一度お試しください。',
  'settings.promptMode': 'プロンプト強度',
  'settings.skillMode': 'スキル参照',
  'settings.mode.full': '標準',
  'settings.mode.minimal': '最小',
  'settings.mode.strict': '積極',
  'settings.mode.off': 'オフ',
  'settings.skill.full': '完全',
  'settings.skill.compact': '簡易',
  'settings.theme': 'テーマ',
  'settings.theme.oxide': 'Oxide (ウォームオレンジ)',
  'settings.theme.blue': 'Blue (ブルー)',
  'settings.theme.neutral': 'Neutral (グレー)',
  'file.preview': 'プレビュー',
  'file.download': 'ダウンロード',
  'instructions.invalid': '上記の <lens> と </lens> は入れ子にせず、対で使ってください。',
  'instructions.missing': '更新できる画面がありません。タグの外に依頼を追加して画面を作成してください。',
  'instructions.failed': '画面を更新できませんでした。データと変更内容を確認して再試行してください。',
  'card.showOriginal': '元の返信を表示（{count} 文字）',
  'card.hideOriginal': '元の返信を隠す',
  'surface.invalid': '入力内容を確認してください。',
  'surface.timeout': '表示の生成がタイムアウトしたため、元の返信を表示します。',
  'surface.failed': '表示を生成できなかったため、元の返信を表示します。',
  'surface.building': 'インタラクティブビューを構築中…',
  'surface.drafting': '回答を準備中…',
  'surface.streaming': 'コンポーネントを更新中…',
  'surface.submitFailed': '送信に失敗しました。もう一度お試しください。',
  'surface.submitted': '✓ 送信済み：{summary}',
  'surface.submittedEditable': '✓ 送信済み：{summary}（変更して再送信可能）',
  'surface.degraded': 'このセクションは表示できません',
  'surface.summaryWithContext': '{label}（{pairs}）',
  'table.exportCsv': 'CSV を出力',
  'table.exportJson': 'JSON を出力',
  'table.copyCsv': 'CSV をコピー',
  'table.copyMd': 'Markdown をコピー',
  'table.copied': 'コピーしました',
  'table.filterPlaceholder': '絞り込み…',
  'table.total': '合計',
  'table.fullscreen': '全画面',
  'table.close': '閉じる',
  'chart.empty': 'グラフデータがありません',
  'quiz.check': '答え合わせ',
  'quiz.retry': 'やり直す',
  'quiz.correct': '正解',
  'quiz.incorrect': '不正解',
  'button.defaultLabel': '確認',
  'tabs.defaultLabel': 'タブ {index}',
} satisfies Record<LensLocaleKey, string>

const es = {
  'settings.title': 'Mejoras visuales',
  'settings.description': 'Convertir respuestas en tarjetas y gráficos automáticamente consume tokens adicionales. Desactivarlo no afecta a las respuestas anteriores.',
  'settings.error': 'No se pudo guardar. Inténtalo de nuevo.',
  'settings.promptMode': 'Modo de aviso',
  'settings.skillMode': 'Referencia',
  'settings.mode.full': 'Estándar',
  'settings.mode.minimal': 'Mínimo',
  'settings.mode.strict': 'Estricto',
  'settings.mode.off': 'Desactivado',
  'settings.skill.full': 'Completa',
  'settings.skill.compact': 'Compacta',
  'settings.theme': 'Tema',
  'settings.theme.oxide': 'Oxide',
  'settings.theme.blue': 'Blue',
  'settings.theme.neutral': 'Neutral',
  'file.preview': 'Vista previa',
  'file.download': 'Descargar',
  'instructions.invalid': 'Usa <lens> y </lens> en pares sin anidarlos.',
  'instructions.missing': 'No hay vista que actualizar. Añade una solicitud fuera de las etiquetas para crearla.',
  'instructions.failed': 'No se actualizó la vista. Revisa los datos y especifica los cambios.',
  'card.showOriginal': 'Ver respuesta original ({count} caracteres)',
  'card.hideOriginal': 'Ocultar respuesta original',
  'surface.invalid': 'Revisa los datos.',
  'surface.timeout': 'Se agotó el tiempo para generar la vista. Se muestra la respuesta original.',
  'surface.failed': 'No se pudo generar la vista. Se muestra la respuesta original.',
  'surface.building': 'Construyendo vista interactiva…',
  'surface.drafting': 'Redactando respuesta…',
  'surface.streaming': 'Actualizando componentes…',
  'surface.submitFailed': 'Error al enviar. Inténtalo de nuevo.',
  'surface.submitted': '✓ Enviado: {summary}',
  'surface.submittedEditable': '✓ Enviado: {summary} (edita para reenviar)',
  'surface.degraded': 'No se pudo mostrar esta sección',
  'surface.summaryWithContext': '{label} ({pairs})',
  'table.exportCsv': 'Exportar CSV',
  'table.exportJson': 'Exportar JSON',
  'table.copyCsv': 'Copiar CSV',
  'table.copyMd': 'Copiar Markdown',
  'table.copied': 'Copiado',
  'table.filterPlaceholder': 'Filtrar…',
  'table.total': 'Total',
  'table.fullscreen': 'Pantalla completa',
  'table.close': 'Cerrar',
  'chart.empty': 'Sin datos para el gráfico',
  'quiz.check': 'Comprobar',
  'quiz.retry': 'Reintentar',
  'quiz.correct': 'Correcto',
  'quiz.incorrect': 'Incorrecto',
  'button.defaultLabel': 'Confirmar',
  'tabs.defaultLabel': 'Pestaña {index}',
} satisfies Record<LensLocaleKey, string>

const fr = {
  'settings.title': 'Améliorations visuelles',
  'settings.description': 'La conversion automatique en cartes et graphiques consomme des tokens supplémentaires. La désactivation ne modifie pas les réponses précédentes.',
  'settings.error': 'Échec de la sauvegarde. Réessayez.',
  'settings.promptMode': 'Mode de guidage',
  'settings.skillMode': 'Référence',
  'settings.mode.full': 'Standard',
  'settings.mode.minimal': 'Minimal',
  'settings.mode.strict': 'Strict',
  'settings.mode.off': 'Désactivé',
  'settings.skill.full': 'Complète',
  'settings.skill.compact': 'Compacte',
  'settings.theme': 'Thème',
  'settings.theme.oxide': 'Oxide',
  'settings.theme.blue': 'Blue',
  'settings.theme.neutral': 'Neutral',
  'file.preview': 'Aperçu',
  'file.download': 'Télécharger',
  'instructions.invalid': 'Utilisez <lens> et </lens> par paires sans les imbriquer.',
  'instructions.missing': 'Aucune vue à modifier. Ajoutez une demande hors des balises pour en créer une.',
  'instructions.failed': 'Vue inchangée. Vérifiez les données et précisez les modifications avant de réessayer.',
  'card.showOriginal': 'Voir la réponse d’origine ({count} caractères)',
  'card.hideOriginal': 'Masquer la réponse d’origine',
  'surface.invalid': 'Vérifiez les données saisies.',
  'surface.timeout': 'Délai de création dépassé. La réponse originale est affichée.',
  'surface.failed': 'Création impossible. La réponse originale est affichée.',
  'surface.building': 'Construction de la vue interactive…',
  'surface.drafting': 'Rédaction de la réponse…',
  'surface.streaming': 'Mise à jour des composants…',
  'surface.submitFailed': 'Échec de l’envoi. Veuillez réessayer.',
  'surface.submitted': '✓ Envoyé : {summary}',
  'surface.submittedEditable': '✓ Envoyé : {summary} (modifier pour renvoyer)',
  'surface.degraded': 'Cette section ne peut pas être affichée',
  'surface.summaryWithContext': '{label} ({pairs})',
  'table.exportCsv': 'Exporter CSV',
  'table.exportJson': 'Exporter JSON',
  'table.copyCsv': 'Copier CSV',
  'table.copyMd': 'Copier Markdown',
  'table.copied': 'Copié',
  'table.filterPlaceholder': 'Filtrer…',
  'table.total': 'Total',
  'table.fullscreen': 'Plein écran',
  'table.close': 'Fermer',
  'chart.empty': 'Aucune donnée graphique',
  'quiz.check': 'Vérifier',
  'quiz.retry': 'Réessayer',
  'quiz.correct': 'Correct',
  'quiz.incorrect': 'Incorrect',
  'button.defaultLabel': 'Confirmer',
  'tabs.defaultLabel': 'Onglet {index}',
} satisfies Record<LensLocaleKey, string>

const de = {
  'settings.title': 'Visuelle Aufbereitung',
  'settings.description': 'Die automatische Umwandlung in Karten und Diagramme verbraucht zusätzliche Tokens. Frühere Antworten bleiben beim Ausschalten unverändert.',
  'settings.error': 'Speichern fehlgeschlagen. Erneut versuchen.',
  'settings.promptMode': 'Hinweismodus',
  'settings.skillMode': 'Referenz',
  'settings.mode.full': 'Standard',
  'settings.mode.minimal': 'Minimal',
  'settings.mode.strict': 'Strikt',
  'settings.mode.off': 'Aus',
  'settings.skill.full': 'Vollständig',
  'settings.skill.compact': 'Kompakt',
  'settings.theme': 'Design',
  'settings.theme.oxide': 'Oxide',
  'settings.theme.blue': 'Blue',
  'settings.theme.neutral': 'Neutral',
  'file.preview': 'Vorschau',
  'file.download': 'Herunterladen',
  'instructions.invalid': 'Verwende <lens> und </lens> paarweise und ohne Verschachtelung.',
  'instructions.missing': 'Keine Ansicht vorhanden. Erstelle zuerst eine mit einer Anfrage außerhalb der Tags.',
  'instructions.failed': 'Ansicht unverändert. Prüfe die Daten und beschreibe die Änderungen genauer.',
  'card.showOriginal': 'Originalantwort anzeigen ({count} Zeichen)',
  'card.hideOriginal': 'Originalantwort ausblenden',
  'surface.invalid': 'Bitte die Eingaben prüfen.',
  'surface.timeout': 'Zeitüberschreitung beim Erstellen der Ansicht. Die ursprüngliche Antwort wird angezeigt.',
  'surface.failed': 'Ansicht konnte nicht erstellt werden. Die ursprüngliche Antwort wird angezeigt.',
  'surface.building': 'Interaktive Ansicht wird erstellt…',
  'surface.drafting': 'Antwort wird vorbereitet…',
  'surface.streaming': 'Komponenten werden aktualisiert…',
  'surface.submitFailed': 'Übermittlung fehlgeschlagen. Bitte erneut versuchen.',
  'surface.submitted': '✓ Gesendet: {summary}',
  'surface.submittedEditable': '✓ Gesendet: {summary} (zum erneuten Senden ändern)',
  'surface.degraded': 'Dieser Abschnitt kann nicht angezeigt werden',
  'surface.summaryWithContext': '{label} ({pairs})',
  'table.exportCsv': 'CSV exportieren',
  'table.exportJson': 'JSON exportieren',
  'table.copyCsv': 'CSV kopieren',
  'table.copyMd': 'Markdown kopieren',
  'table.copied': 'Kopiert',
  'table.filterPlaceholder': 'Filtern…',
  'table.total': 'Summe',
  'table.fullscreen': 'Vollbild',
  'table.close': 'Schließen',
  'chart.empty': 'Keine Diagrammdaten',
  'quiz.check': 'Prüfen',
  'quiz.retry': 'Erneut versuchen',
  'quiz.correct': 'Richtig',
  'quiz.incorrect': 'Falsch',
  'button.defaultLabel': 'Bestätigen',
  'tabs.defaultLabel': 'Tab {index}',
} satisfies Record<LensLocaleKey, string>

const ru = {
  'settings.title': 'Визуальное оформление',
  'settings.description': 'Автоматическое преобразование ответов в карточки и диаграммы расходует дополнительные токены. Отключение не влияет на прежние ответы.',
  'settings.error': 'Не удалось сохранить. Повторите попытку.',
  'settings.promptMode': 'Режим подсказок',
  'settings.skillMode': 'Справочник',
  'settings.mode.full': 'Стандарт',
  'settings.mode.minimal': 'Минимум',
  'settings.mode.strict': 'Строгий',
  'settings.mode.off': 'Выкл.',
  'settings.skill.full': 'Полный',
  'settings.skill.compact': 'Краткий',
  'settings.theme': 'Тема',
  'settings.theme.oxide': 'Oxide',
  'settings.theme.blue': 'Blue',
  'settings.theme.neutral': 'Neutral',
  'file.preview': 'Просмотр',
  'file.download': 'Скачать',
  'instructions.invalid': 'Используйте парные теги <lens> и </lens> без вложенности.',
  'instructions.missing': 'Нет представления для обновления. Добавьте запрос вне тегов, чтобы создать его.',
  'instructions.failed': 'Не удалось обновить представление. Проверьте данные и уточните изменения.',
  'card.showOriginal': 'Показать исходный ответ ({count} симв.)',
  'card.hideOriginal': 'Скрыть исходный ответ',
  'surface.invalid': 'Проверьте введённые данные.',
  'surface.timeout': 'Время создания представления истекло. Показан исходный ответ.',
  'surface.failed': 'Не удалось создать представление. Показан исходный ответ.',
  'surface.building': 'Создание интерактивного представления…',
  'surface.drafting': 'Подготовка ответа…',
  'surface.streaming': 'Обновление компонентов…',
  'surface.submitFailed': 'Не удалось отправить. Повторите попытку.',
  'surface.submitted': '✓ Отправлено: {summary}',
  'surface.submittedEditable': '✓ Отправлено: {summary} (измените для повторной отправки)',
  'surface.degraded': 'Не удалось отобразить этот раздел',
  'surface.summaryWithContext': '{label} ({pairs})',
  'table.exportCsv': 'Экспорт CSV',
  'table.exportJson': 'Экспорт JSON',
  'table.copyCsv': 'Копировать CSV',
  'table.copyMd': 'Копировать Markdown',
  'table.copied': 'Скопировано',
  'table.filterPlaceholder': 'Фильтр…',
  'table.total': 'Итого',
  'table.fullscreen': 'На весь экран',
  'table.close': 'Закрыть',
  'chart.empty': 'Нет данных для графика',
  'quiz.check': 'Проверить',
  'quiz.retry': 'Ещё раз',
  'quiz.correct': 'Верно',
  'quiz.incorrect': 'Неверно',
  'button.defaultLabel': 'Подтвердить',
  'tabs.defaultLabel': 'Вкладка {index}',
} satisfies Record<LensLocaleKey, string>

const pt = {
  'settings.title': 'Melhorias visuais',
  'settings.description': 'A conversão automática em cartões e gráficos consome tokens extras. Desativar a opção não altera as respostas anteriores.',
  'settings.error': 'Falha ao salvar. Tente novamente.',
  'settings.promptMode': 'Modo de aviso',
  'settings.skillMode': 'Referência',
  'settings.mode.full': 'Padrão',
  'settings.mode.minimal': 'Mínimo',
  'settings.mode.strict': 'Estrito',
  'settings.mode.off': 'Desativado',
  'settings.skill.full': 'Completa',
  'settings.skill.compact': 'Compacta',
  'settings.theme': 'Tema',
  'settings.theme.oxide': 'Oxide',
  'settings.theme.blue': 'Blue',
  'settings.theme.neutral': 'Neutral',
  'file.preview': 'Prévia',
  'file.download': 'Baixar',
  'instructions.invalid': 'Use <lens> e </lens> em pares, sem aninhamento.',
  'instructions.missing': 'Não há visualização para atualizar. Faça um pedido fora das tags para criar uma.',
  'instructions.failed': 'Visualização inalterada. Confira os dados e especifique as alterações antes de tentar novamente.',
  'card.showOriginal': 'Ver resposta original ({count} caracteres)',
  'card.hideOriginal': 'Ocultar resposta original',
  'surface.invalid': 'Confira os dados inseridos.',
  'surface.timeout': 'Tempo esgotado ao gerar a visualização. A resposta original é exibida.',
  'surface.failed': 'Não foi possível gerar a visualização. A resposta original é exibida.',
  'surface.building': 'Construindo visualização interativa…',
  'surface.drafting': 'Elaborando resposta…',
  'surface.streaming': 'Atualizando componentes…',
  'surface.submitFailed': 'Falha ao enviar. Tente novamente.',
  'surface.submitted': '✓ Enviado: {summary}',
  'surface.submittedEditable': '✓ Enviado: {summary} (edite para reenviar)',
  'surface.degraded': 'Não foi possível exibir esta seção',
  'surface.summaryWithContext': '{label} ({pairs})',
  'table.exportCsv': 'Exportar CSV',
  'table.exportJson': 'Exportar JSON',
  'table.copyCsv': 'Copiar CSV',
  'table.copyMd': 'Copiar Markdown',
  'table.copied': 'Copiado',
  'table.filterPlaceholder': 'Filtrar…',
  'table.total': 'Total',
  'table.fullscreen': 'Tela cheia',
  'table.close': 'Fechar',
  'chart.empty': 'Sem dados para o gráfico',
  'quiz.check': 'Verificar',
  'quiz.retry': 'Tentar novamente',
  'quiz.correct': 'Correto',
  'quiz.incorrect': 'Incorreto',
  'button.defaultLabel': 'Confirmar',
  'tabs.defaultLabel': 'Aba {index}',
} satisfies Record<LensLocaleKey, string>

export const LENS_DICTIONARIES: Record<LensLocaleCode, Record<LensLocaleKey, string>> = {
  zh,
  en,
  ja,
  es,
  fr,
  de,
  ru,
  pt,
}

export type LensTranslate = (key: LensLocaleKey, params?: Record<string, string | number>) => string

export interface HostLocaleService {
  register(ns: string, dictionaries: Record<string, Record<string, string>>): () => void
  bind(ns: string): (key: string, params?: Record<string, string | number>) => string
  subscribe(listener: () => void): () => void
}

const SUPPORTED_SET = new Set<string>(SUPPORTED_LOCALES)

export function resolveFallbackLocale(lang?: string): LensLocaleCode {
  const raw =
    lang ??
    (typeof document !== 'undefined' ? document.documentElement.lang : '') ??
    (typeof navigator !== 'undefined' ? navigator.language : '')
  const candidate = (raw || (typeof navigator !== 'undefined' ? navigator.language : '')).trim().toLowerCase()
  const primary = candidate.split(/[-_]/)[0]
  return SUPPORTED_SET.has(primary) ? (primary as LensLocaleCode) : 'en'
}

function formatMessage(template: string, params?: Record<string, string | number>): string {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  )
}

export function createLensTranslator(locale?: LensLocaleCode): LensTranslate {
  return (key, params) => {
    const dict = LENS_DICTIONARIES[locale ?? resolveFallbackLocale()]
    return formatMessage(dict[key], params)
  }
}

export interface LensLocaleSnapshot {
  readonly revision: number
  readonly t: LensTranslate
}

export interface LensLocaleBridge {
  getSnapshot(): LensLocaleSnapshot
  subscribe(listener: () => void): () => void
  setTranslator(t: LensTranslate): void
  resetToFallback(): void
}

export function createLensLocaleBridge(): LensLocaleBridge {
  const fallbackTranslator = createLensTranslator()
  let snapshot: LensLocaleSnapshot = { revision: 0, t: fallbackTranslator }
  const listeners = new Set<() => void>()

  const notify = (t: LensTranslate) => {
    snapshot = { revision: snapshot.revision + 1, t }
    for (const listener of listeners) listener()
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    setTranslator: (t) => notify(t),
    resetToFallback: () => notify(fallbackTranslator),
  }
}

const defaultFallbackT: LensTranslate = createLensTranslator()

const LensLocaleContext = createContext<LensTranslate>(defaultFallbackT)

export interface LensLocaleProviderProps {
  t: LensTranslate
  children: React.ReactNode
}

export function LensLocaleProvider({ t, children }: LensLocaleProviderProps): React.ReactElement {
  return React.createElement(LensLocaleContext.Provider, { value: t }, children)
}

export function useLensT(): LensTranslate {
  return useContext(LensLocaleContext)
}
