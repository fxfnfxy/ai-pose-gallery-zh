export interface PortraitPose {
  id: string
  group: number
  name: string
  lines: string[]
  /** 名字 + 动作分行，可直接复制给出图工具；不包含「关键」提醒。 */
  text: string
  tip: string
  image: string
  sourceImage: string
  tags: string[]
}

export interface PortraitPoseGroup {
  id: number
  title: string
  intro: string
  sheet: string
  poses: string[]
}

export interface PortraitPoseTag {
  name: string
  ids: string[]
}

export interface PortraitPoseMethod {
  principles: string[]
  steps: string[]
  checks: string[]
}

export interface PortraitPoseLibrary {
  title: string
  subtitle: string
  source: {
    repo: string
    fork: string
    author: string
    revision: string
    license: string
  }
  stats: { poses: number; groups: number; tags: number }
  groups: PortraitPoseGroup[]
  tags: PortraitPoseTag[]
  poses: PortraitPose[]
  method: PortraitPoseMethod
}
