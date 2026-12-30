import { queryOptions } from '@tanstack/react-query'
import type { PortraitPoseLibrary } from '@/types/portraitPose'

/** 站点可能部署在 /pose/ 子路径下，用 Vite 的 BASE_URL 拼数据地址。 */
const BASE_PATH = import.meta.env.BASE_URL.replace(/\/$/, '')
export const PORTRAIT_POSES_DATA_VERSION = '20261230'

export const portraitPosesQuery = queryOptions({
  queryKey: ['skill', 'portrait-poses', PORTRAIT_POSES_DATA_VERSION],
  staleTime: Infinity,
  queryFn: async () => {
    const res = await fetch(`${BASE_PATH}/data/portrait-poses-zh.json?v=${PORTRAIT_POSES_DATA_VERSION}`)
    if (!res.ok) throw new Error(`加载写真动作数据失败: HTTP ${res.status}`)
    return (await res.json()) as PortraitPoseLibrary
  },
})
