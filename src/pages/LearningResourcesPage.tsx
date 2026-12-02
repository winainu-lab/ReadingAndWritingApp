import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, BookOpen, Check, ChevronLeft, ChevronRight, ExternalLink, Eye, FileSearch, Heart, LockKeyhole, Plus, Search, Share2, User } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { EmptyState, LoadingState } from '../components/ui'
import { getBrandLogoUrl, useAppSettings } from '../hooks/useAppSettings'
import { applyResourceThumbnailFallback, resolveResourceThumbnail } from '../lib/googleDrive'
import { supabase } from '../lib/supabase'
import type { LearningResource } from '../types/app'

type SortMode = 'latest' | 'likes' | 'views'

const PAGE_SIZE = 12
const LIKED_STORAGE_KEY = 'korat2_liked_resources_v1'

function loadLikedIds(): Set<string> {
  try {
    const raw = window.localStorage.getItem(LIKED_STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return new Set(Array.isArray(parsed) ? parsed : [])
  } catch {
    return new Set()
  }
}

function saveLikedIds(ids: Set<string>) {
  try {
    window.localStorage.setItem(LIKED_STORAGE_KEY, JSON.stringify([...ids]))
  } catch {
    // ignore storage quota errors
  }
}

function formatPublisher(resource: LearningResource) {
  const name = resource.publisher_name?.trim() || 'ผู้ดูแลระบบ'
  const rolePrefix = resource.publisher_role === 'supervisor' ? 'ศน. ' : resource.publisher_role === 'teacher' ? 'ครู' : ''
  const display = rolePrefix && !name.startsWith(rolePrefix.trim()) ? `${rolePrefix}${name}` : name
  return resource.publisher_school ? `${display} · ${resource.publisher_school}` : display
}

export function LearningResourcesPage() {
  const { session } = useAuth()
  const { settings } = useAppSettings()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [category, setCategory] = useState('ทั้งหมด')
  const [gradeFilter, setGradeFilter] = useState('ทั้งหมด')
  const [sortMode, setSortMode] = useState<SortMode>('latest')
  const [page, setPage] = useState(1)
  const [likedIds, setLikedIds] = useState<Set<string>>(() => loadLikedIds())
  const [copiedId, setCopiedId] = useState<string | null>(null)
  const contentRef = useRef<HTMLElement>(null)
  const logoUrl = getBrandLogoUrl(settings.logo_path)

  const resources = useQuery({
    queryKey: ['public-learning-resources'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_public_learning_resources')
      if (error) throw error
      return data as LearningResource[]
    },
  })

  const categories = useMemo(
    () => ['ทั้งหมด', ...Array.from(new Set((resources.data ?? []).map((item) => item.category)))],
    [resources.data],
  )
  const grades = useMemo(
    () => ['ทั้งหมด', ...Array.from(new Set((resources.data ?? []).map((item) => item.grade_level || 'ทุกระดับ')))],
    [resources.data],
  )

  const filteredResources = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase('th')
    const list = (resources.data ?? []).filter((item) => {
      const grade = item.grade_level || 'ทุกระดับ'
      const matchesCat = category === 'ทั้งหมด' || item.category === category
      const matchesGrade = gradeFilter === 'ทั้งหมด' || grade === gradeFilter
      const matchesSearch =
        !keyword ||
        item.title.toLocaleLowerCase('th').includes(keyword) ||
        (item.description ?? '').toLocaleLowerCase('th').includes(keyword) ||
        (item.publisher_name ?? '').toLocaleLowerCase('th').includes(keyword) ||
        (item.publisher_school ?? '').toLocaleLowerCase('th').includes(keyword)
      return matchesCat && matchesGrade && matchesSearch
    })

    if (sortMode === 'likes') {
      return [...list].sort((a, b) => (b.like_count ?? 0) - (a.like_count ?? 0) || b.created_at.localeCompare(a.created_at))
    }
    if (sortMode === 'views') {
      return [...list].sort((a, b) => (b.view_count ?? 0) - (a.view_count ?? 0) || b.created_at.localeCompare(a.created_at))
    }
    return list
  }, [resources.data, search, category, gradeFilter, sortMode])

  const totalPages = Math.max(1, Math.ceil(filteredResources.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pagedResources = useMemo(
    () => filteredResources.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredResources, safePage],
  )

  useEffect(() => {
    setPage(1)
  }, [search, category, gradeFilter, sortMode])

  const goToPage = (nextPage: number) => {
    setPage(nextPage)
    contentRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  const handleOpenResource = (resource: LearningResource) => {
    queryClient.setQueryData<LearningResource[]>(['public-learning-resources'], (prev) =>
      prev?.map((item) => (item.id === resource.id ? { ...item, view_count: (item.view_count ?? 0) + 1 } : item)),
    )
    void supabase.rpc('record_resource_view', { p_resource_id: resource.id })
  }

  const handleToggleLike = async (resource: LearningResource) => {
    const currentlyLiked = likedIds.has(resource.id)
    const delta = currentlyLiked ? -1 : 1
    const nextLiked = new Set(likedIds)
    if (currentlyLiked) nextLiked.delete(resource.id)
    else nextLiked.add(resource.id)
    setLikedIds(nextLiked)
    saveLikedIds(nextLiked)

    queryClient.setQueryData<LearningResource[]>(['public-learning-resources'], (prev) =>
      prev?.map((item) =>
        item.id === resource.id ? { ...item, like_count: Math.max(0, (item.like_count ?? 0) + delta) } : item,
      ),
    )

    const { data, error } = await supabase.rpc('toggle_resource_like', { p_resource_id: resource.id, p_delta: delta })
    if (!error && typeof data === 'number') {
      queryClient.setQueryData<LearningResource[]>(['public-learning-resources'], (prev) =>
        prev?.map((item) => (item.id === resource.id ? { ...item, like_count: data } : item)),
      )
    }
  }

  const handleCopyShare = async (resource: LearningResource) => {
    const url = resource.public_url || window.location.href
    try {
      await navigator.clipboard.writeText(url)
      setCopiedId(resource.id)
      window.setTimeout(() => setCopiedId((cur) => (cur === resource.id ? null : cur)), 1800)
    } catch {
      // clipboard unavailable
    }
  }

  const startIndex = filteredResources.length ? (safePage - 1) * PAGE_SIZE + 1 : 0
  const endIndex = Math.min(safePage * PAGE_SIZE, filteredResources.length)

  return <main className="resource-library">
    <header className="resource-library__header thai-pattern">
      <Link to="/" className="resource-back"><ArrowLeft size={18} /> {session ? 'กลับแดชบอร์ด' : 'กลับหน้าแรก'}</Link>
      <div className="resource-library__brand">{logoUrl ? <img src={logoUrl} alt={`โลโก้ ${settings.affiliation}`} /> : <BookOpen />}<div><strong>{settings.system_name}</strong><span>{settings.affiliation}</span></div></div>
      {session && <Link to="/resources-admin" className="resource-back"><Plus size={17} /> แชร์ใบความรู้</Link>}
    </header>

    <section className="resource-library__hero">
      <p className="eyebrow">พื้นที่เรียนรู้และแบ่งปันสื่อสำหรับครูและผู้สนใจ</p>
      <h1>ศึกษาเอกสารและใบความรู้</h1>
      <p>รวมเอกสารประกอบ แบบฝึก และใบความรู้จากศึกษานิเทศก์ ครู และผู้ดูแลระบบ</p>
      <div className="resource-search"><Search size={20} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ค้นหาชื่อเอกสาร เนื้อหา ชื่อผู้เผยแพร่ หรือโรงเรียน" /></div>
      <div className="resource-filters" aria-label="กรองประเภทเอกสาร">{categories.map((item) => <button key={item} className={category === item ? 'active' : ''} onClick={() => setCategory(item)}>{item}</button>)}</div>
      <div className="resource-subfilters">
        <label>
          ระดับชั้น
          <select value={gradeFilter} onChange={(event) => setGradeFilter(event.target.value)}>
            {grades.map((g) => <option key={g} value={g}>{g}</option>)}
          </select>
        </label>
        <label>
          เรียงตาม
          <select value={sortMode} onChange={(event) => setSortMode(event.target.value as SortMode)}>
            <option value="latest">ล่าสุด</option>
            <option value="likes">ถูกใจมากสุด</option>
            <option value="views">เปิดดูมากสุด</option>
          </select>
        </label>
        {filteredResources.length > 0 && (
          <span className="resource-count-summary">
            แสดง {startIndex}–{endIndex} จาก {filteredResources.length.toLocaleString('th-TH')} รายการ
          </span>
        )}
      </div>
    </section>

    <section ref={contentRef} className="resource-library__content">
      {resources.isLoading ? <LoadingState label="กำลังเตรียมเอกสาร" /> : pagedResources.length ? (
        <>
          <div className="resource-card-grid">
            {pagedResources.map((resource) => {
              const isLiked = likedIds.has(resource.id)
              return (
                <article className={`resource-card ${resource.is_locked ? 'resource-card--locked' : ''}`} key={resource.id}>
                  <img src={resolveResourceThumbnail(resource.public_url ?? '', resource.thumbnail_url)} alt={`ภาพตัวอย่าง ${resource.title}`} loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={(event) => applyResourceThumbnailFallback(event.currentTarget, resource.public_url ?? '')} />
                  <div className="resource-card__shade" />
                  <div className="resource-card__badges">
                    <span className="resource-card__category">{resource.category}</span>
                    {resource.grade_level && resource.grade_level !== 'ทุกระดับ' && (
                      <span className="resource-card__grade">{resource.grade_level}</span>
                    )}
                  </div>
                  {resource.is_locked && <div className="resource-card__lock"><LockKeyhole /><strong>เอกสารล็อกอยู่</strong><span>ผู้ดูแลยังไม่เปิดให้เข้าชม</span></div>}
                  <div className="resource-card__content">
                    <h2>{resource.title}</h2>
                    {resource.description && <p>{resource.description}</p>}
                    <div className="resource-card__publisher">
                      <User size={14} />
                      <span>{formatPublisher(resource)}</span>
                    </div>
                    <div className="resource-card__stats">
                      <span className="resource-stat" title="จำนวนครั้งที่เปิดดู">
                        <Eye size={15} /> {(resource.view_count ?? 0).toLocaleString('th-TH')}
                      </span>
                      <button
                        type="button"
                        className={`resource-like-btn ${isLiked ? 'is-liked' : ''}`}
                        aria-pressed={isLiked}
                        aria-label={isLiked ? 'ยกเลิกถูกใจ' : 'ถูกใจเอกสารนี้'}
                        onClick={() => void handleToggleLike(resource)}
                      >
                        <Heart size={15} fill={isLiked ? 'currentColor' : 'none'} />
                        <span>{(resource.like_count ?? 0).toLocaleString('th-TH')}</span>
                      </button>
                      {resource.public_url && !resource.is_locked && (
                        <button
                          type="button"
                          className="resource-share-btn"
                          title="คัดลอกลิงก์เอกสาร"
                          aria-label="คัดลอกลิงก์เอกสาร"
                          onClick={() => void handleCopyShare(resource)}
                        >
                          {copiedId === resource.id ? <Check size={15} /> : <Share2 size={15} />}
                        </button>
                      )}
                    </div>
                    {resource.public_url && !resource.is_locked ? (
                      <a href={resource.public_url} target="_blank" rel="noreferrer" onClick={() => handleOpenResource(resource)}>
                        เปิดดูเอกสาร <ExternalLink size={17} />
                      </a>
                    ) : (
                      <span className="resource-card__disabled"><LockKeyhole size={16} /> ยังไม่เปิดให้ดู</span>
                    )}
                  </div>
                </article>
              )
            })}
          </div>

          {totalPages > 1 && (
            <nav className="resource-pagination" aria-label="เปลี่ยนหน้าเอกสาร">
              <button type="button" disabled={safePage <= 1} onClick={() => goToPage(safePage - 1)}>
                <ChevronLeft size={16} /> ก่อนหน้า
              </button>
              <div className="resource-pagination__pages">
                {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((num) => (
                  <button
                    key={num}
                    type="button"
                    className={num === safePage ? 'active' : ''}
                    aria-current={num === safePage ? 'page' : undefined}
                    onClick={() => goToPage(num)}
                  >
                    {num}
                  </button>
                ))}
              </div>
              <button type="button" disabled={safePage >= totalPages} onClick={() => goToPage(safePage + 1)}>
                ถัดไป <ChevronRight size={16} />
              </button>
            </nav>
          )}
        </>
      ) : <EmptyState icon={<FileSearch />} title="ยังไม่มีเอกสารในหมวดนี้" description={search ? 'ลองเปลี่ยนคำค้นหาหรือเลือกประเภททั้งหมด' : 'ครู ศึกษานิเทศก์ หรือผู้ดูแลระบบสามารถแชร์เอกสารจาก Google Drive ได้ในระบบ'} />}
    </section>

    <footer className="resource-library__footer"><strong>{settings.system_name}</strong><span>{settings.footer_text}</span></footer>
  </main>
}
