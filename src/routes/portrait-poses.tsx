import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import {
  BookOpenIcon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  PlusIcon,
  RotateCcwIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react'
import { useMemo, useState } from 'react'
import { portraitPosesQuery } from '@/api/portraitPoses'
import { EmptyState } from '@/components/common/EmptyState'
import { PageHeader } from '@/components/common/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { referenceImageUrl } from '@/lib/recipeImages'
import { toast } from '@/lib/notifications'
import { cn } from '@/lib/utils'
import { useStudio } from '@/store/studioStore'
import type { PoseItem } from '@/types/gallery'
import type { PortraitPose, PortraitPoseGroup } from '@/types/portraitPose'

export const Route = createFileRoute('/portrait-poses')({
  staticData: { title: '写真动作 Skill' },
  loader: ({ context }) => context.queryClient.ensureQueryData(portraitPosesQuery),
  pendingComponent: () => <Skeleton className="h-[540px] rounded-[22px]" />,
  component: PortraitPosesPage,
})

const HAN_NUMS = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九']
const MAX_SELECTED = 9

function buildGridPrompt(poses: PortraitPose[]): string {
  if (poses.length === 1) return poses[0].text
  const n = poses.length
  const cols = n % 3 === 0 ? 3 : n % 2 === 0 ? 2 : n
  const rows = Math.floor(n / cols)
  const label = n < 10 ? HAN_NUMS[n] : String(n)
  const head = `${label}宫格，${rows} 行 ${cols} 列，同一个人做 ${n} 个动作，顺序从左到右、从上到下。`
  const body = poses.map((p, i) => `第 ${i + 1} 格，${p.name}。${p.lines.join('')}`)
  return [head, ...body].join('\n')
}

async function copyToClipboard(text: string, message: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast(message)
  } catch {
    toast.error('复制失败，请手动选择文本复制')
  }
}

function PortraitPosesPage() {
  const { data } = useSuspenseQuery(portraitPosesQuery)
  const { recipe, setPose, safeMode } = useStudio()
  const navigate = useNavigate()

  const [groupFilter, setGroupFilter] = useState<number | 'all'>('all')
  const [tagFilter, setTagFilter] = useState('all')
  const [query, setQuery] = useState('')
  const [showMethod, setShowMethod] = useState(false)
  const [selected, setSelected] = useState<string[]>([])
  const [viewer, setViewer] = useState<PortraitPose | null>(null)
  const [sheetViewer, setSheetViewer] = useState<PortraitPoseGroup | null>(null)

  const groupById = useMemo(() => new Map(data.groups.map((g) => [g.id, g])), [data.groups])
  const poseById = useMemo(() => new Map(data.poses.map((p) => [p.id, p])), [data.poses])
  const q = query.trim().toLowerCase()

  const filtered = useMemo(() => {
    return data.poses.filter((p) => {
      if (groupFilter !== 'all' && p.group !== groupFilter) return false
      if (tagFilter !== 'all' && !p.tags.includes(tagFilter)) return false
      if (!q) return true
      const group = groupById.get(p.group)
      const haystack = `${p.id} ${p.name} ${p.lines.join(' ')} ${p.tip} ${p.tags.join(' ')} ${group?.title || ''}`.toLowerCase()
      return haystack.includes(q)
    })
  }, [data.poses, groupFilter, tagFilter, q, groupById])

  const visibleGroups = useMemo(
    () =>
      data.groups
        .map((g) => ({ ...g, items: filtered.filter((p) => p.group === g.id) }))
        .filter((g) => g.items.length > 0),
    [data.groups, filtered]
  )

  const selectedPoses = useMemo(
    () => selected.map((id) => poseById.get(id)).filter((p): p is PortraitPose => Boolean(p)),
    [selected, poseById]
  )

  const resetFilters = () => {
    setGroupFilter('all')
    setTagFilter('all')
    setQuery('')
  }

  const toggleSelected = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id)
      if (prev.length >= MAX_SELECTED) {
        toast.error(`一次最多选 ${MAX_SELECTED} 个动作`)
        return prev
      }
      return [...prev, id]
    })
  }

  const applyPoseReference = (p: PortraitPose) => {
    const groupTitle = groupById.get(p.group)?.title || '写真动作'
    const pose: PoseItem = {
      id: `skill-${p.id}`,
      体系: '写真动作 Skill',
      姿势编号: p.id,
      分类: groupTitle,
      姿势名称: p.name,
      角度: '正面',
      缩略图: p.image,
      原图: p.image,
      检索: `${p.id} ${p.name} ${groupTitle} ${p.lines.join(' ')}`,
    }
    setPose(pose)
    toast(`已把「${p.name}」设为姿势参考，正在打开 AI 合成台`)
    void navigate({ to: '/studio' })
  }

  const groupCounts = useMemo(() => {
    const map = new Map<number, number>()
    data.poses.forEach((p) => {
      if (tagFilter !== 'all' && !p.tags.includes(tagFilter)) return
      if (q && !`${p.id} ${p.name} ${p.lines.join(' ')} ${p.tip} ${p.tags.join(' ')}`.toLowerCase().includes(q)) return
      map.set(p.group, (map.get(p.group) || 0) + 1)
    })
    return map
  }, [data.poses, tagFilter, q])

  const totalSelected = selectedPoses.length
  const gridReady = totalSelected === 1 || [4, 6, 9].includes(totalSelected)

  return (
    <>
      <PageHeader
        title={data.title}
        description={`${data.subtitle} · 来自 ${data.source.author} 的开源动作库，每条含白模图与可直接复制的动作文字`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="secondary">72 个动作</Badge>
            <Button variant="outline" size="sm" onClick={() => setShowMethod((v) => !v)}>
              <BookOpenIcon className="size-3.5" />
              {showMethod ? '收起拆动作方法' : '拆动作方法'}
            </Button>
            <Button variant="outline" size="sm" asChild>
              <a href={data.source.repo} target="_blank" rel="noopener noreferrer">
                <ExternalLinkIcon className="size-3.5" />
                原作者仓库
              </a>
            </Button>
          </div>
        }
      />

      {/* 关键提示条 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-primary/15 bg-primary/5 px-4 py-3 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">一句话记住写法：</span>
        <span>左右按<b className="text-foreground">画面</b>看</span>
        <span>手腿认根不认落点</span>
        <span>头歪多少写清楚</span>
        <span>看不见就说看不见</span>
        <span className="text-muted-foreground/80">动作只写身体与镜头，长相、服装、光归写真提示词管。</span>
      </div>

      {showMethod && (
        <section className="rounded-[22px] border border-border/70 bg-muted p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold">拆动作方法 · 从一张图写出能照着做的文字</h2>
              <p className="mt-0.5 text-xs text-muted-foreground">四件事：拆图、挑动作、写提示词、对图；下面是可以直接照着操作的简版。</p>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setShowMethod(false)}>
              <XIcon className="size-3.5" />
              收起
            </Button>
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <div className="rounded-2xl bg-background p-4">
              <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
                <SparklesIcon className="size-4 text-primary" />
                写法原则
              </h3>
              <ol className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                {data.method.principles.map((x, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                      {i + 1}
                    </span>
                    <span>{x}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="rounded-2xl bg-background p-4">
              <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
                <BookOpenIcon className="size-4 text-primary" />
                拆图五步
              </h3>
              <ol className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                {data.method.steps.map((x, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-primary/10 text-[10px] font-bold text-primary">
                      {i + 1}
                    </span>
                    <span>{x}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="rounded-2xl bg-background p-4">
              <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold">
                <CheckIcon className="size-4 text-primary" />
                写完再对一遍图
              </h3>
              <ul className="space-y-2 text-xs leading-relaxed text-muted-foreground">
                {data.method.checks.map((x, i) => (
                  <li key={i} className="flex gap-2">
                    <CheckIcon className="mt-0.5 size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{x}</span>
                  </li>
                ))}
              </ul>
              <p className="mt-3 rounded-lg bg-amber-500/10 px-2.5 py-2 text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                原作者说明：72 条文字都对着图逐条核对过，但还没有拿到出图工具里逐个实测；锁脸、穿搭、光可配合 ai-portrait-photo 使用。
              </p>
            </div>
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">
            来源：<a className="underline underline-offset-2 hover:text-foreground" href={data.source.repo} target="_blank" rel="noopener noreferrer">{data.source.repo}</a>
            ；作者 {data.source.author}，当前整理自提交 {data.source.revision}。{data.source.license}
            完整 Skill 原文、72 条 references 与切图脚本也在本仓库 <code className="rounded bg-background px-1">skills/ai-portrait-pose/</code>。
          </p>
        </section>
      )}

      {/* 组别切换 */}
      <div className="flex gap-2 overflow-x-auto pb-1 sm:flex-wrap sm:pb-0">
        <button
          type="button"
          onClick={() => setGroupFilter('all')}
          className={cn(
            'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
            groupFilter === 'all' ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground'
          )}
        >
          全部 ({data.poses.length})
        </button>
        {data.groups.map((g) => {
          const cnt = groupCounts.get(g.id) || 0
          return (
            <button
              key={g.id}
              type="button"
              onClick={() => setGroupFilter(g.id)}
              title={g.title}
              className={cn(
                'shrink-0 rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
                groupFilter === g.id ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground hover:text-foreground',
                cnt === 0 && 'opacity-45'
              )}
            >
              {g.id} · {g.title} ({cnt})
            </button>
          )
        })}
      </div>

      {/* 搜索与用途筛选 */}
      <div className="grid gap-3 rounded-[22px] bg-muted p-4 sm:grid-cols-[minmax(0,1fr)_220px_auto]">
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索编号、动作名或文字（如 3-7、坐着、托脸、手机）…"
            className="bg-background pl-9"
          />
        </div>
        <Select value={tagFilter} onValueChange={setTagFilter}>
          <SelectTrigger className="w-full bg-background">
            <SelectValue placeholder="按用途 / 场景找动作" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部用途 / 场景</SelectItem>
            {data.tags.map((tag) => (
              <SelectItem key={tag.name} value={tag.name}>
                {tag.name} ({tag.ids.length})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="ghost" size="sm" onClick={resetFilters} className="h-9">
          <RotateCcwIcon className="size-3.5" />
          重置
        </Button>
      </div>

      {/* 已选动作 tray */}
      {totalSelected > 0 && (
        <section className="sticky top-2 z-20 rounded-2xl border border-primary/25 bg-background/95 p-3 shadow-md backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="mr-1 text-xs font-semibold">
                已选动作 {totalSelected}/{MAX_SELECTED}
              </span>
              {selectedPoses.map((p) => (
                <Badge key={p.id} variant="secondary" className="gap-1 py-1 text-[11px]">
                  {p.id} {p.name}
                  <button
                    type="button"
                    aria-label={`移除 ${p.id}`}
                    className="ml-0.5 rounded-full opacity-70 hover:opacity-100"
                    onClick={() => toggleSelected(p.id)}
                  >
                    <XIcon className="size-3" />
                  </button>
                </Badge>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] text-muted-foreground">
                {gridReady ? '可直接复制宫格提示词' : '建议选 4 / 6 / 9 个拼宫格'}
              </span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setSelected([])}
              >
                清空
              </Button>
              <Button
                size="sm"
                onClick={() =>
                  void copyToClipboard(
                    buildGridPrompt(selectedPoses),
                    totalSelected === 1 ? '已复制动作提示词' : `已复制 ${totalSelected} 个动作的宫格提示词`
                  )
                }
              >
                <CopyIcon className="size-3.5" />
                {totalSelected === 1 ? '复制提示词' : '复制宫格提示词'}
              </Button>
            </div>
          </div>
          {!gridReady && totalSelected > 1 && (
            <p className="mt-1.5 text-[11px] text-muted-foreground">
              当前 {totalSelected} 个也能复制；按原作者脚本的排版习惯，4 个为 2×2、6 个为 3×2、9 个为 3×3，其余数量会排成单行或偶数行。
            </p>
          )}
        </section>
      )}

      {/* 动作卡片 */}
      {visibleGroups.length === 0 ? (
        <EmptyState title="没有找到匹配的动作" description="试试换一个关键词，或重置组别与用途筛选。" />
      ) : (
        <div className="flex flex-col gap-8">
          {visibleGroups.map((group) => (
            <section key={group.id} id={`pose-group-${group.id}`} className="min-w-0">
              <div className="mb-3 flex items-start gap-3">
                <button
                  type="button"
                  title="查看本组九宫格白模图"
                  onClick={() => setSheetViewer(group)}
                  className="hidden size-20 shrink-0 cursor-zoom-in overflow-hidden rounded-2xl bg-muted p-1 ring-1 ring-border/60 transition hover:ring-primary/50 sm:block"
                >
                  <img src={referenceImageUrl(group.sheet)} alt={`第 ${group.id} 组九宫格`} loading="lazy" className="h-full w-full rounded-xl object-cover" />
                </button>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{group.id}</Badge>
                    <h2 className="text-base font-bold sm:text-lg">{group.title}</h2>
                    <span className="text-xs text-muted-foreground">
                      {group.items.length} / {group.poses.length} 个动作
                    </span>
                  </div>
                  {group.intro && <p className="mt-1 max-w-4xl text-xs leading-relaxed text-muted-foreground">{group.intro}</p>}
                </div>
              </div>

              <div className="grid gap-4 lg:grid-cols-2">
                {group.items.map((p) => {
                  const picked = selected.includes(p.id)
                  const isRecipePose = recipe.pose?.id === `skill-${p.id}`
                  return (
                    <article key={p.id} className="group flex gap-2 rounded-[20px] bg-muted p-2 transition hover:shadow-md sm:gap-3 sm:p-2.5">
                      <button
                        type="button"
                        onClick={() => setViewer(p)}
                        className="relative aspect-3/4 w-24 shrink-0 cursor-zoom-in overflow-hidden rounded-2xl bg-background sm:w-32"
                        aria-label={`查看 ${p.id} ${p.name} 大图`}
                      >
                        <img
                          src={referenceImageUrl(p.image)}
                          alt={`${p.id} ${p.name} 白模动作参考`}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                        <span className="absolute top-1.5 left-1.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          {p.id}
                        </span>
                        {picked && (
                          <span className="absolute right-1.5 bottom-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow">
                            <CheckIcon className="size-3" />
                          </span>
                        )}
                      </button>

                      <div className="flex min-w-0 flex-1 flex-col gap-2">
                        <div className="flex items-start justify-between gap-1.5">
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-bold sm:text-[15px]">{p.id} {p.name}</h3>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {group.id} · {group.title}
                            </p>
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 shrink-0 px-2 text-[11px]"
                            onClick={() => void copyToClipboard(p.text, `已复制「${p.name}」动作提示词`)}
                            title="复制动作文字（不含关键提醒）"
                          >
                            <CopyIcon className="size-3.5" />
                            复制
                          </Button>
                        </div>

                        <div className="space-y-0.5 rounded-xl bg-background/70 px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground sm:text-xs">
                          {p.lines.map((line) => (
                            <p key={line}>{line}</p>
                          ))}
                        </div>

                        {p.tip && (
                          <p className="rounded-lg bg-amber-500/10 px-2 py-1 text-[11px] leading-relaxed text-amber-800 dark:text-amber-300">
                            <span className="font-semibold">关键：</span>
                            {p.tip}
                          </p>
                        )}

                        {p.tags.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {p.tags.map((tag) => (
                              <button
                                key={tag}
                                type="button"
                                onClick={() => setTagFilter(tag)}
                                className="rounded-full bg-background px-2 py-0.5 text-[10px] text-muted-foreground transition hover:text-foreground"
                              >
                                #{tag}
                              </button>
                            ))}
                          </div>
                        )}

                        <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-0.5">
                          <Button
                            size="sm"
                            variant={picked ? 'secondary' : 'outline'}
                            className="h-7 px-2.5 text-[11px]"
                            onClick={() => toggleSelected(p.id)}
                          >
                            {picked ? <CheckIcon className="size-3.5" /> : <PlusIcon className="size-3.5" />}
                            {picked ? '已选宫格' : '选入宫格'}
                          </Button>
                          <Button
                            size="sm"
                            variant={isRecipePose ? 'secondary' : 'default'}
                            className="h-7 px-2.5 text-[11px]"
                            onClick={() => applyPoseReference(p)}
                            title="设为姿势参考并前往 AI 合成台"
                          >
                            <SparklesIcon className="size-3.5" />
                            {isRecipePose ? '已设为姿势参考 · 去合成台' : '用作姿势参考'}
                          </Button>
                        </div>
                      </div>
                    </article>
                  )
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* 动作大图 */}
      <Dialog open={Boolean(viewer)} onOpenChange={(open) => !open && setViewer(null)}>
        <DialogContent className="max-h-[92dvh] w-[95vw] max-w-4xl overflow-y-auto p-0 sm:max-w-4xl">
          {viewer && (
            <div className="grid gap-0 md:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
              <div className="flex items-center justify-center bg-muted p-4">
                <img
                  src={referenceImageUrl(viewer.image)}
                  alt={`${viewer.id} ${viewer.name}`}
                  className="max-h-[70dvh] w-full rounded-2xl object-contain"
                />
              </div>
              <div className="flex flex-col gap-3 p-4 sm:p-5">
                <DialogHeader>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge>{viewer.id}</Badge>
                    <Badge variant="secondary">第 {viewer.group} 组 · {groupById.get(viewer.group)?.title}</Badge>
                  </div>
                  <DialogTitle className="mt-2 text-xl leading-snug">{viewer.name}</DialogTitle>
                </DialogHeader>
                <div className="space-y-1.5 rounded-2xl bg-muted p-3 text-sm leading-relaxed">
                  {viewer.lines.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
                {viewer.tip && (
                  <p className="rounded-xl bg-amber-500/10 px-3 py-2 text-xs leading-relaxed text-amber-800 dark:text-amber-300">
                    <span className="font-semibold">关键：</span>
                    {viewer.tip}
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <Button onClick={() => void copyToClipboard(viewer.text, `已复制「${viewer.name}」动作提示词`)}>
                    <CopyIcon className="size-4" />
                    复制动作文字
                  </Button>
                  <Button variant="outline" onClick={() => applyPoseReference(viewer)}>
                    <SparklesIcon className="size-4" />
                    用作姿势参考
                  </Button>
                </div>
                <p className="text-[11px] leading-relaxed text-muted-foreground">
                  复制文字只含动作名与动作/镜头分解，不含「关键」提醒。出图时再把服装、场景、光线与人物参考接在后面。
                </p>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* 组九宫格大图 */}
      <Dialog open={Boolean(sheetViewer)} onOpenChange={(open) => !open && setSheetViewer(null)}>
        <DialogContent className="max-h-[92dvh] w-[95vw] max-w-4xl overflow-y-auto p-4 sm:p-5">
          {sheetViewer && (
            <div className="flex flex-col gap-3">
              <DialogHeader>
                <DialogTitle>第 {sheetViewer.id} 组 · {sheetViewer.title} · 九宫格白模参考</DialogTitle>
              </DialogHeader>
              <img
                src={referenceImageUrl(sheetViewer.sheet)}
                alt={`第 ${sheetViewer.id} 组九宫格 ${sheetViewer.title}`}
                className="mx-auto max-h-[72dvh] w-auto max-w-full rounded-2xl object-contain"
              />
              <p className="text-xs leading-relaxed text-muted-foreground">
                图上编号对应 1–9 格；每格的动作文字在上方卡片里。白模图可作为动作参考随提示词一起传给出图工具。
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* 版权与说明 */}
      <footer className="rounded-2xl border border-border/60 bg-muted/60 px-4 py-3 text-[11px] leading-relaxed text-muted-foreground">
        写真动作原文与白模图来自 <a className="underline underline-offset-2 hover:text-foreground" href={data.source.repo} target="_blank" rel="noopener noreferrer">{data.source.repo}</a>（作者 {data.source.author}，fork: <a className="underline underline-offset-2 hover:text-foreground" href={data.source.fork} target="_blank" rel="noopener noreferrer">fxfnfxy/ai-portrait-pose-skill</a>）。
        原作者仓库未声明许可证；这些动作文字与图片不纳入本项目的 MIT 代码许可，再分发前请先确认原作者授权。
        {safeMode ? ' 当前为 SFW 模式，本页 72 个动作均为日常写真动作。' : ''}
      </footer>
    </>
  )
}
