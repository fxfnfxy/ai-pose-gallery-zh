import { ZoomViewport } from '@/components/common/ZoomViewport'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  DicesIcon,
  DownloadIcon,
  ExternalLinkIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  SparklesIcon,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { toast } from '@/lib/notifications'
import { ANGLES, isNsfwPose, isNsfwPoseSystem, posesQuery } from '@/api/gallery'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { poseImagePath, poseThumbPath } from '@/lib/recipeImages'
import { cn } from '@/lib/utils'
import { useStudio } from '@/store/studioStore'
import type { PoseGroup, PoseItem } from '@/types/gallery'
import { localSearchText, poseName, t, term } from '@/i18n'

export const Route = createFileRoute('/poses')({
  staticData: { title: '动作姿势库' },
  loader: ({ context }) => context.queryClient.ensureQueryData(posesQuery),
  pendingComponent: () => <Skeleton className="h-[540px] rounded-[22px]" />,
  component: PosesPage,
})

function PosesPage() {
  const { data } = useSuspenseQuery(posesQuery)
  const { recipe, togglePose, safeMode, requestUnlockNsfw, poseDepthMode, setPoseDepthMode } = useStudio()
  const navigate = useNavigate()

  const [line, setLine] = useState('')
  const [category, setCategory] = useState('all')
  const [angle, setAngle] = useState('')
  const [viewMode, setViewMode] = useState<'group' | 'single'>('group')
  const [query, setQuery] = useState('')
  const [shown, setShown] = useState(60)
  const [hoverAngles, setHoverAngles] = useState<Record<string, string>>({})
  const [viewer, setViewer] = useState<{ groupIndex: number; item: PoseItem } | null>(null)
  const [urlRestored, setUrlRestored] = useState(false)

  const activeLine = safeMode && line && isNsfwPoseSystem(line) ? '' : line

  const baseItems = useMemo(
    () => (safeMode ? data.items.filter((x) => !isNsfwPose(x)) : data.items),
    [data.items, safeMode]
  )
  const baseGroups = useMemo(
    () => (safeMode ? data.groups.filter((g) => !isNsfwPose(g)) : data.groups),
    [data.groups, safeMode]
  )
  const visibleLines = useMemo(
    () => (safeMode ? data.lines.filter((l) => !isNsfwPoseSystem(l)) : data.lines),
    [data.lines, safeMode]
  )
  const hiddenNsfwCount = data.items.length - baseItems.length

  const categories = useMemo(() => {
    const filtered = baseItems.filter((x) => !activeLine || x.体系 === activeLine)
    return [...new Set(filtered.map((x) => x.分类).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-CN'))
  }, [baseItems, activeLine])

  const q = query.trim().toLowerCase()

  const filteredGroups = useMemo(() => {
    return baseGroups.filter((g) => {
      if (activeLine && g.system !== activeLine) return false
      if (category !== 'all' && g.category !== category) return false
      return g.items.some((it) => {
        if (angle && it.角度 !== angle) return false
        if (q && !`${it.姿势名称} ${it.id} ${it.分类} ${it.姿势编号} ${it.体系} ${localSearchText([poseName(it), it.分类, it.体系])}`.toLowerCase().includes(q)) return false
        return true
      })
    })
  }, [baseGroups, activeLine, category, angle, q])

  const filteredSingles = useMemo(() => {
    return baseItems.filter((it) => {
      if (activeLine && it.体系 !== activeLine) return false
      if (category !== 'all' && it.分类 !== category) return false
      if (angle && it.角度 !== angle) return false
      if (q && !`${it.姿势名称} ${it.id} ${it.分类} ${it.姿势编号} ${it.体系} ${localSearchText([poseName(it), it.分类, it.体系])}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [baseItems, activeLine, category, angle, q])

  const resetFilters = () => {
    setLine('')
    setCategory('all')
    setAngle('')
    setQuery('')
    setShown(60)
  }

  // 深链：?pose=<图片 id>&depth=1 直接打开对应姿势，方便把某个视角发给别人。
  useEffect(() => {
    if (urlRestored) return
    setUrlRestored(true)
    const params = new URLSearchParams(window.location.search)
    const poseId = params.get('pose')
    if (!poseId) return
    const wantDepth = params.get('depth') === '1' || params.get('style') === 'depth'
    const gIdx = baseGroups.findIndex((g) => g.items.some((x) => x.id === poseId))
    if (gIdx < 0) return
    const item = baseGroups[gIdx].items.find((x) => x.id === poseId)
    if (!item) return
    if (wantDepth && !poseDepthMode) setPoseDepthMode(true)
    setViewer({ groupIndex: gIdx, item })
  }, [urlRestored, baseGroups, poseDepthMode, setPoseDepthMode])

  // 打开/切换/关闭弹窗时把当前姿势与参考模式写回地址栏，关闭时清掉。
  useEffect(() => {
    if (!urlRestored) return
    const url = new URL(window.location.href)
    if (viewer) {
      url.searchParams.set('pose', viewer.item.id)
      if (poseDepthMode) url.searchParams.set('depth', '1')
      else url.searchParams.delete('depth')
    } else {
      url.searchParams.delete('pose')
      url.searchParams.delete('depth')
    }
    window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`)
  }, [viewer, poseDepthMode, urlRestored])

  const openRandomPose = () => {
    if (!filteredGroups.length) {
      toast.error(t('当前筛选下没有可抽取的姿势'))
      return
    }
    const grp = filteredGroups[Math.floor(Math.random() * filteredGroups.length)]
    const candidates = grp.order.filter((x) => !angle || x.角度 === angle)
    const item = candidates[Math.floor(Math.random() * candidates.length)] || grp.order[0]
    if (!item) return
    setViewer({ groupIndex: filteredGroups.indexOf(grp), item })
  }

  const copyText = async (text: string, okMessage: string) => {
    try {
      await navigator.clipboard.writeText(text)
      toast.success(okMessage)
    } catch {
      toast.error(t('复制失败，请手动选择文本复制'))
    }
  }

  const copyPosePrompt = (it: PoseItem) => {
    const mode = poseDepthMode ? t('深度图') : t('线稿')
    const text = [
      poseName(it),
      `${t('动作分类')}：${term(it.分类)} · ${term(it.体系)}`,
      `${t('视角')}：${term(it.角度)} · ${t('参考模式')}：${mode}`,
      t('用法：以参考图中的姿势为准，保留身体朝向、重心、手部位置、腿脚关系和镜头角度；参考图只用于动作示意。'),
    ].join('\n')
    void copyText(text, t('已复制姿势说明'))
  }

  const sendPoseToStudio = (it: PoseItem) => {
    const picked = recipe.pose?.id === it.id && Boolean(recipe.pose?.useDepth) === poseDepthMode
    if (!picked) togglePose(it)
    void navigate({ to: '/studio' })
  }

  // Keyboard navigation in dialog
  useEffect(() => {
    if (!viewer) return
    const onKey = (e: KeyboardEvent) => {
      const grp = filteredGroups[viewer.groupIndex]
      if (!grp) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const dir = e.key === 'ArrowRight' ? 1 : -1
        const idx = grp.order.findIndex((x) => x.id === viewer.item.id)
        const nextItem = grp.order[(idx + dir + grp.order.length) % grp.order.length]
        if (nextItem) setViewer({ groupIndex: viewer.groupIndex, item: nextItem })
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault()
        const dir = e.key === 'ArrowDown' ? 1 : -1
        const nextIdx = viewer.groupIndex + dir
        if (nextIdx >= 0 && nextIdx < filteredGroups.length) {
          const nextGrp = filteredGroups[nextIdx]
          const nextItem = nextGrp.angles[viewer.item.角度] || nextGrp.order[0]
          setViewer({ groupIndex: nextIdx, item: nextItem })
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [viewer, filteredGroups])

  const getActiveGroupItem = (group: PoseGroup): PoseItem => {
    const overrideAngle = hoverAngles[group.key]
    if (overrideAngle && group.angles[overrideAngle]) return group.angles[overrideAngle]
    if (angle && group.angles[angle]) return group.angles[angle]
    return group.order[0]
  }

  const totalCount = viewMode === 'group' ? filteredGroups.length : filteredSingles.length

  return (
    <>
      <PageHeader
        title={t('动作姿势库')}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {/* 线稿 / 深度图 切换 */}
            <div className="inline-flex items-center rounded-lg border border-border/70 bg-muted p-0.5">
              <button
                type="button"
                onClick={() => setPoseDepthMode(false)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition',
                  !poseDepthMode
                    ? 'bg-background text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {t('线稿')}
              </button>
              <button
                type="button"
                onClick={() => setPoseDepthMode(true)}
                className={cn(
                  'rounded-md px-2.5 py-1 text-xs font-medium transition',
                  poseDepthMode
                    ? 'bg-primary text-primary-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {t('深度图 (Depth)')}
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <Button
                variant={viewMode === 'group' ? 'default' : 'outline'}
                size="sm"
                onClick={() => {
                  setViewMode('group')
                  setShown(60)
                }}
              >
                {t('分组')}
              </Button>
              <Button
                variant={viewMode === 'single' ? 'default' : 'outline'}
                size="sm"
                onClick={() => {
                  setViewMode('single')
                  setShown(96)
                }}
              >
                {t('单张')}
              </Button>
            </div>
          </div>
        }
      />

      {/* 参考工作台总览：从挑姿势到出图的快捷入口 */}
      <section className="relative overflow-hidden rounded-[24px] border border-border/70 bg-gradient-to-br from-primary/15 via-muted to-background p-5 sm:p-6">
        <div className="pointer-events-none absolute -top-24 -right-20 size-64 rounded-full bg-primary/10 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <Badge variant="secondary" className="mb-2">POSE WORKBENCH</Badge>
            <h2 className="text-xl font-bold tracking-tight sm:text-2xl">{t('挑一个姿势，下一步直接出图')}</h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {t('把同一姿势的线稿与深度图放在一起对照：先按视角筛选、放大核对关节和重心，再一键送进 AI 合成台。')}
            </p>
            <div className="mt-4 flex flex-wrap gap-2 text-xs">
              <span className="rounded-full bg-background/80 px-3 py-1 font-medium shadow-xs">{t('{n} 组姿势', { n: baseGroups.length })}</span>
              <span className="rounded-full bg-background/80 px-3 py-1 font-medium shadow-xs">{t('{n} 张参考图', { n: baseItems.length })}</span>
              <span className="rounded-full bg-background/80 px-3 py-1 font-medium shadow-xs">{t('5 个视角')}</span>
              <span className="rounded-full bg-background/80 px-3 py-1 font-medium shadow-xs">{t('线稿 + 深度图')}</span>
              {safeMode && <span className="rounded-full bg-emerald-500/10 px-3 py-1 font-medium text-emerald-700 dark:text-emerald-300">{t('安全模式已开启')}</span>}
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button onClick={openRandomPose} className="shadow-sm">
              <DicesIcon className="size-4" />
              {t('随机姿势')}
            </Button>
            <Button variant="outline" onClick={() => void navigate({ to: '/studio' })}>
              <SparklesIcon className="size-4" />
              {t('去 AI 合成台')}
            </Button>
          </div>
        </div>
        <ol className="relative mt-5 grid gap-2 text-xs text-muted-foreground sm:grid-cols-3">
          <li className="flex items-center gap-2 rounded-xl bg-background/65 px-3 py-2 backdrop-blur-sm">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">1</span>
            <span>{t('挑姿势：按体系、分类或关键词筛选')}</span>
          </li>
          <li className="flex items-center gap-2 rounded-xl bg-background/65 px-3 py-2 backdrop-blur-sm">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">2</span>
            <span>{t('对视角：切换线稿 / 深度图，核对动作')}</span>
          </li>
          <li className="flex items-center gap-2 rounded-xl bg-background/65 px-3 py-2 backdrop-blur-sm">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">3</span>
            <span>{t('点「用此姿势生成」，带着参考图去合成台')}</span>
          </li>
        </ol>
      </section>

      {/* 体系切换药丸 */}
      <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:pb-0">
        <button
          type="button"
          onClick={() => {
            setLine('')
            setCategory('all')
            setShown(60)
          }}
          className={cn(
            'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
            activeLine === '' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'
          )}
        >
          {t('全部')} ({baseItems.length})
        </button>
        {visibleLines.map((l) => {
          const cnt = data.items.filter((x) => x.体系 === l).length
          const isNsfw = isNsfwPoseSystem(l)
          return (
            <button
              key={l}
              type="button"
              onClick={() => {
                setLine(l)
                setCategory('all')
                setShown(60)
              }}
              className={cn(
                'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
                activeLine === l ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'
              )}
            >
              {term(l)} ({cnt}){isNsfw ? ' · 18+' : ''}
            </button>
          )
        })}
        {safeMode && hiddenNsfwCount > 0 && (
          <button
            type="button"
            onClick={() =>
              requestUnlockNsfw(() => {
                setLine('全身单人・性感系')
                setCategory('all')
                setShown(60)
              })
            }
            className="shrink-0 rounded-full border border-dashed border-rose-500/40 bg-rose-500/5 px-3.5 py-1.5 text-sm font-medium text-rose-600 transition-colors hover:bg-rose-500/10 dark:text-rose-400"
          >
            🔒 {t('解锁 18+ 性感/双人系')} ({hiddenNsfwCount})
          </button>
        )}
      </div>

      {/* 搜索与筛选面板 */}
      <div className="grid gap-3 rounded-[22px] bg-muted p-4 @xl/main:grid-cols-2 @4xl/main:grid-cols-[minmax(0,1fr)_200px_minmax(0,auto)_auto]">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => {
              setQuery(e.target.value)
              setShown(60)
            }}
            placeholder={t('搜索姿势名称、编号 (如 P001)、分类或 ID…')}
            className="bg-background pl-9"
          />
        </div>

        <Select
          value={category}
          onValueChange={(v) => {
            setCategory(v)
            setShown(60)
          }}
        >
          <SelectTrigger className="w-full bg-background">
            <SelectValue placeholder={t('动作分类')} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t('全部动作分类')}</SelectItem>
            {categories.map((c) => (
              <SelectItem key={c} value={c}>
                {term(c)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center gap-1 overflow-x-auto rounded-lg bg-background p-1">
          {['', ...ANGLES].map((a) => (
            <button
              key={a || 'all'}
              type="button"
              onClick={() => {
                setAngle(a)
                setShown(60)
              }}
              className={cn(
                'shrink-0 whitespace-nowrap rounded-md px-2.5 py-1 text-xs font-medium transition',
                angle === a ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {a ? term(a) : t('全部视角')}
            </button>
          ))}
        </div>

        <Button variant="ghost" size="sm" onClick={resetFilters} className="h-9">
          <RotateCcwIcon className="size-3.5" />
          {t('重置')}
        </Button>
      </div>

      {/* 列表区 */}
      {totalCount === 0 ? (
        <EmptyState title={t('没有找到匹配的姿势')} description={t('试试更换搜索词或重置筛选条件')} />
      ) : viewMode === 'group' ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {filteredGroups.slice(0, shown).map((group, gIdx) => {
            const item = getActiveGroupItem(group)
            const picked = recipe.pose?.id === item.id
            return (
              <div
                key={group.key}
                className="group flex flex-col overflow-hidden rounded-[20px] bg-muted p-2 transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div
                  onClick={() => setViewer({ groupIndex: gIdx, item })}
                  className="relative aspect-3/4 cursor-zoom-in overflow-hidden rounded-2xl bg-background"
                >
                  <img
                    src={`/pose/${poseThumbPath(item, poseDepthMode)}`}
                    alt={`${poseName(group)} · ${term(item.角度)}`}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-x-2 top-2 flex items-center justify-between gap-1">
                    <span className="rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {group.number}
                    </span>
                    <span className="rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-900 shadow-xs">
                      {term(item.角度)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      togglePose(item)
                    }}
                    className={cn(
                      'absolute bottom-2 left-2 flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white shadow transition',
                      picked ? 'bg-emerald-600' : 'bg-black/75 hover:bg-primary'
                    )}
                  >
                    {picked ? <CheckIcon className="size-3" /> : <PlusIcon className="size-3" />}
                    {picked ? t('已选') : t('加入配方')}
                  </button>
                </div>

                <div className="px-1.5 pt-2.5 pb-1.5">
                  <div className="line-clamp-2 min-h-[36px] text-xs leading-snug font-semibold">{poseName(group)}</div>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-muted-foreground">
                    <span className="truncate">{term(group.system)}</span>
                    <span className="shrink-0 font-medium text-foreground/80">{term(group.category)}</span>
                  </div>
                </div>

                {/* 5 角度缩略图切换条 */}
                <div className="mt-auto grid grid-cols-5 gap-1 pt-1">
                  {ANGLES.map((ang) => {
                    const angItem = group.angles[ang]
                    if (!angItem) return <div key={ang} />
                    const isCurrent = angItem.id === item.id
                    return (
                      <button
                        key={ang}
                        type="button"
                        onMouseEnter={() => setHoverAngles((prev) => ({ ...prev, [group.key]: ang }))}
                        onClick={() => setHoverAngles((prev) => ({ ...prev, [group.key]: ang }))}
                        className={cn(
                          'overflow-hidden rounded-lg border p-0.5 transition',
                          isCurrent ? 'border-primary bg-background' : 'border-transparent opacity-75 hover:opacity-100'
                        )}
                      >
                        <img
                          src={`/pose/${poseThumbPath(angItem, poseDepthMode)}`}
                          alt={term(ang)}
                          loading="lazy"
                          className="aspect-square w-full rounded-md object-cover"
                        />
                        <span className="mt-0.5 block text-center text-[9px] text-muted-foreground">{term(ang)}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {filteredSingles.slice(0, shown).map((item) => {
            const picked = recipe.pose?.id === item.id
            const gIdx = filteredGroups.findIndex((g) => g.items.some((x) => x.id === item.id))
            return (
              <div
                key={item.id}
                className="group flex flex-col overflow-hidden rounded-[20px] bg-muted p-2 transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div
                  onClick={() => setViewer({ groupIndex: Math.max(0, gIdx), item })}
                  className="relative aspect-3/4 cursor-zoom-in overflow-hidden rounded-2xl bg-background"
                >
                  <img
                    src={`/pose/${poseThumbPath(item, poseDepthMode)}`}
                    alt={poseName(item)}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-x-2 top-2 flex items-center justify-between gap-1">
                    <span className="rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {item.姿势编号}
                    </span>
                    <span className="rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-zinc-900">
                      {term(item.角度)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation()
                      togglePose(item)
                    }}
                    className={cn(
                      'absolute bottom-2 left-2 flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold text-white shadow transition',
                      picked ? 'bg-emerald-600' : 'bg-black/75 hover:bg-primary'
                    )}
                  >
                    {picked ? <CheckIcon className="size-3" /> : <PlusIcon className="size-3" />}
                    {picked ? t('已选') : t('加入配方')}
                  </button>
                </div>
                <div className="px-1.5 pt-2 pb-1">
                  <div className="line-clamp-2 text-xs font-semibold">{poseName(item)}</div>
                  <div className="mt-1 truncate font-mono text-[10px] text-muted-foreground">{item.id}</div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {shown < totalCount && (
        <div className="flex justify-center pt-2">
          <Button variant="outline" onClick={() => setShown((s) => s + 60)}>
            {t('加载更多（剩余 {n} {unit}）', { n: totalCount - shown, unit: viewMode === 'group' ? t('组') : t('张') })}
          </Button>
        </div>
      )}

      {/* 高清大图预览弹窗 */}
      <Dialog open={Boolean(viewer)} onOpenChange={(o) => !o && setViewer(null)}>
        <DialogContent className="max-h-[90dvh] w-[95vw] max-w-4xl overflow-y-auto p-0 sm:max-w-4xl">
          {viewer && (() => {
            const grp = filteredGroups[viewer.groupIndex]
            const it = viewer.item
            const picked = recipe.pose?.id === it.id && Boolean(recipe.pose?.useDepth) === poseDepthMode
            const activeImgPath = poseImagePath(it, poseDepthMode)
            return (
              <div className="grid md:grid-cols-[1fr_300px]">
                <div className="relative flex max-h-[78dvh] min-h-[min(360px,65dvh)] items-center justify-center bg-muted/60 p-4">
                  <ZoomViewport imageUrl={`/pose/${activeImgPath}`} alt={poseName(it)} className="min-h-0 h-[58dvh]" />
                  {grp && grp.order.length > 1 && (
                    <>
                      <Button
                        variant="secondary"
                        size="icon"
                        aria-label={t('上一张图片')} className="absolute top-1/2 left-3 min-h-11 min-w-11 -translate-y-1/2 rounded-full shadow"
                        onClick={() => {
                          const idx = grp.order.findIndex((x) => x.id === it.id)
                          const next = grp.order[(idx - 1 + grp.order.length) % grp.order.length]
                          setViewer({ groupIndex: viewer.groupIndex, item: next })
                        }}
                      >
                        <ChevronLeftIcon className="size-4" />
                      </Button>
                      <Button
                        variant="secondary"
                        size="icon"
                        aria-label={t('下一张图片')} className="absolute top-1/2 right-3 min-h-11 min-w-11 -translate-y-1/2 rounded-full shadow"
                        onClick={() => {
                          const idx = grp.order.findIndex((x) => x.id === it.id)
                          const next = grp.order[(idx + 1) % grp.order.length]
                          setViewer({ groupIndex: viewer.groupIndex, item: next })
                        }}
                      >
                        <ChevronRightIcon className="size-4" />
                      </Button>
                    </>
                  )}
                </div>

                <div className="flex flex-col justify-between gap-4 border-t p-5 md:border-t-0 md:border-l">
                  <div className="space-y-4">
                    <DialogHeader>
                      <div className="flex flex-wrap items-center gap-2">
                        <Badge>{it.姿势编号}</Badge>
                        <Badge variant="outline">{term(it.角度)}</Badge>
                        <div className="ml-auto inline-flex items-center rounded-md border bg-muted p-0.5">
                          <button
                            type="button"
                            onClick={() => setPoseDepthMode(false)}
                            className={cn(
                              'rounded px-2 py-0.5 text-[11px] font-medium transition',
                              !poseDepthMode ? 'bg-background text-foreground shadow-2xs' : 'text-muted-foreground'
                            )}
                          >
                            {t('线稿')}
                          </button>
                          <button
                            type="button"
                            onClick={() => setPoseDepthMode(true)}
                            className={cn(
                              'rounded px-2 py-0.5 text-[11px] font-medium transition',
                              poseDepthMode ? 'bg-primary text-primary-foreground shadow-2xs' : 'text-muted-foreground'
                            )}
                          >
                            {t('深度图')}
                          </button>
                        </div>
                      </div>
                      <DialogTitle className="mt-2 text-lg leading-snug">{poseName(it)}</DialogTitle>
                    </DialogHeader>
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      {poseDepthMode
                        ? t('深度图用明暗层次表达身体前后与重心，适合作为 Depth / ControlNet 类参考。')
                        : t('线稿用清晰轮廓表达关节、重心与遮挡关系，适合作为图生图或角色姿势参考。')}
                    </p>

                    <div className="flex items-center justify-between rounded-lg bg-muted px-2.5 py-1.5 font-mono text-xs">
                      <span className="truncate">{it.id}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(it.id)
                          toast.success(t('已复制姿势 ID'))
                        }}
                        className="ml-2 shrink-0 text-primary hover:underline"
                      >
                        <CopyIcon className="size-3.5" />
                      </button>
                    </div>

                    {grp && (
                      <div>
                        <div className="mb-1.5 text-xs font-medium text-muted-foreground">{t('切换视角（← / →）')}</div>
                        <div className="grid grid-cols-5 gap-1.5">
                          {ANGLES.map((ang) => {
                            const angItem = grp.angles[ang]
                            if (!angItem) return null
                            return (
                              <button
                                key={ang}
                                type="button"
                                onClick={() => setViewer({ groupIndex: viewer.groupIndex, item: angItem })}
                                className={cn(
                                  'overflow-hidden rounded-lg border p-0.5',
                                  angItem.id === it.id ? 'border-primary bg-muted' : 'border-transparent opacity-70'
                                )}
                              >
                                <img src={`/pose/${poseThumbPath(angItem, poseDepthMode)}`} alt={term(ang)} className="aspect-square w-full rounded object-cover" />
                                <span className="mt-0.5 block text-center text-[10px]">{term(ang)}</span>
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}

                    <dl className="grid grid-cols-[68px_1fr] gap-y-1.5 text-xs">
                      <dt className="text-muted-foreground">{t('所属体系')}</dt>
                      <dd className="font-medium">{term(it.体系)}</dd>
                      <dt className="text-muted-foreground">{t('动作分类')}</dt>
                      <dd className="font-medium">{term(it.分类)}</dd>
                      <dt className="text-muted-foreground">{t('当前模式')}</dt>
                      <dd className="font-medium">{poseDepthMode ? t('深度图 (Depth Map)') : t('线稿参考')}</dd>
                      <dt className="text-muted-foreground">{t('原图尺寸')}</dt>
                      <dd className="font-medium">900 × 1200 {poseDepthMode ? 'WebP' : 'PNG'}</dd>
                    </dl>
                  </div>

                  <div className="flex flex-col gap-2">
                    <Button onClick={() => sendPoseToStudio(it)}>
                      <SparklesIcon className="size-4" />
                      {picked ? t('已选好，去合成台生成') : t('用此姿势生成')}
                    </Button>
                    <div className="grid grid-cols-2 gap-2">
                      <Button onClick={() => togglePose(it)} variant={picked ? 'secondary' : 'outline'} size="sm">
                        {picked ? <CheckIcon className="size-3.5" /> : <PlusIcon className="size-3.5" />}
                        {picked ? t('移出配方') : t('仅加入配方')}
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => copyPosePrompt(it)}>
                        <CopyIcon className="size-3.5" />
                        {t('复制姿势说明')}
                      </Button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <Button variant="outline" size="sm" asChild>
                        <a href={`/pose/${activeImgPath}`} download={`${it.id}${poseDepthMode ? '_depth.webp' : '.png'}`}>
                          <DownloadIcon className="size-3.5" />
                          {poseDepthMode ? t('下载深度图') : t('下载 PNG')}
                        </a>
                      </Button>
                      <Button variant="outline" size="sm" asChild>
                        <a href={`/pose/${activeImgPath}`} target="_blank" rel="noopener noreferrer">
                          <ExternalLinkIcon className="size-3.5" />
                          {t('新窗口原图')}
                        </a>
                      </Button>
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-muted-foreground"
                      onClick={() => void copyText(window.location.href, t('已复制当前姿势的分享链接'))}
                    >
                      <CopyIcon className="size-3.5" />
                      {t('复制当前视角的分享链接')}
                    </Button>
                  </div>
                </div>
              </div>
            )
          })()}
        </DialogContent>
      </Dialog>
    </>
  )
}
