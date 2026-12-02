import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BookType, CheckCircle2, Image as ImageIcon, Pencil, Plus, Search, Trash2, Volume2 } from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { Button, EmptyState, LoadingState, Modal, Notice, PageHeader } from '../components/ui'
import { supabase } from '../lib/supabase'
import { getWordImageUrl, QUICK_WORD_EMOJIS, resolveWordImageUrl, REVIEW_STATUS_LABELS } from '../lib/wordVisuals'
import type { Skill, VocabularyWord, WordReviewStatus } from '../types/app'

interface WordSkillLink {
  skill_id: string
  word_id: string
  word: VocabularyWord | null
}

const VOCABULARY_PAGE_SIZE = 1000

async function loadAllWordLinks() {
  const rows: WordSkillLink[] = []
  for (let from = 0; ; from += VOCABULARY_PAGE_SIZE) {
    const { data, error } = await supabase
      .from('word_skills')
      .select('skill_id,word_id,word:words(id,display_text,normalized_text,pronunciation,syllable_count,difficulty,source_note,is_active,review_status,emoji,image_path)')
      .order('skill_id')
      .order('word_id')
      .range(from, from + VOCABULARY_PAGE_SIZE - 1)
    if (error) throw error
    const page = data as unknown as WordSkillLink[]
    rows.push(...page)
    if (page.length < VOCABULARY_PAGE_SIZE) return rows
  }
}

async function uploadWordImage(wordId: string, file: File) {
  const ext = file.name.split('.').pop()?.toLowerCase() || 'png'
  const path = `${wordId}-${Date.now()}.${ext}`
  const { error } = await supabase.storage.from('word-images').upload(path, file, { upsert: true })
  if (error) throw error
  return path
}

export function VocabularyPage() {
  const { profile } = useAuth()
  const queryClient = useQueryClient()
  const [search, setSearch] = useState('')
  const [skillFilter, setSkillFilter] = useState('all')
  const [syllableFilter, setSyllableFilter] = useState('all')
  const [reviewFilter, setReviewFilter] = useState<'all' | WordReviewStatus>('all')
  const [showCreate, setShowCreate] = useState(false)
  const [createSkillId, setCreateSkillId] = useState('')
  const [createEmoji, setCreateEmoji] = useState('')
  const [editingWord, setEditingWord] = useState<VocabularyWord | null>(null)
  const [editEmoji, setEditEmoji] = useState('')
  const [editImageFile, setEditImageFile] = useState<File | null>(null)
  const [clearEditImage, setClearEditImage] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const canManage = profile?.role === 'admin' || profile?.role === 'supervisor'
  const openCreate = (skillId?: string) => {
    setCreateSkillId(skillId ?? (skillFilter === 'all' ? '' : skillFilter))
    setCreateEmoji('')
    setShowCreate(true)
  }
  const closeCreate = () => { setShowCreate(false); setCreateSkillId(''); setCreateEmoji('') }
  const openEdit = (word: VocabularyWord) => {
    setEditingWord(word)
    setEditEmoji(word.emoji ?? '')
    setEditImageFile(null)
    setClearEditImage(false)
  }

  const skills = useQuery({ queryKey: ['skills'], queryFn: async () => { const { data, error } = await supabase.from('skills').select('*').order('sort_order'); if (error) throw error; return data as Skill[] } })
  const wordLinks = useQuery({ queryKey: ['vocabulary-by-skill'], queryFn: loadAllWordLinks })

  const sections = useMemo(() => {
    const keyword = search.trim().toLocaleLowerCase('th')
    return (skills.data ?? []).filter((skill) => skillFilter === 'all' || skill.id === skillFilter).map((skill) => ({
      skill,
      words: (wordLinks.data ?? [])
        .filter((link) => link.skill_id === skill.id && link.word?.is_active)
        .map((link) => link.word!)
        .filter((word) => {
          const status = word.review_status ?? 'approved'
          return (
            (syllableFilter === 'all' || word.syllable_count === Number(syllableFilter)) &&
            (reviewFilter === 'all' || status === reviewFilter) &&
            (!keyword || word.display_text.toLocaleLowerCase('th').includes(keyword) || word.pronunciation?.toLocaleLowerCase('th').includes(keyword))
          )
        }),
    })).filter((section) => (!keyword && reviewFilter === 'all') || section.words.length)
  }, [skills.data, wordLinks.data, search, skillFilter, syllableFilter, reviewFilter])

  const allWords = [...new Map((wordLinks.data ?? []).map((entry) => entry.word).filter((word): word is VocabularyWord => Boolean(word?.is_active)).map((word) => [word.id, word])).values()]
  const missingPronunciation = allWords.filter((word) => !word.pronunciation).length
  const pendingReviewCount = allWords.filter((word) => word.review_status === 'pending' || word.review_status === 'needs_fix').length
  const withVisualsCount = allWords.filter((word) => Boolean(word.emoji || word.image_path)).length

  const createWord = useMutation({
    mutationFn: async ({ skillId, display, pronunciation, syllableCount, difficulty, emoji }: { skillId: string; display: string; pronunciation: string; syllableCount: number; difficulty: number; emoji: string }) => {
      const normalized = display.trim()
      const spoken = pronunciation.trim() || null
      const cleanEmoji = emoji.trim() || null
      const { data: existing, error: lookupError } = await supabase.from('words').select('id').eq('normalized_text', normalized).maybeSingle()
      if (lookupError) throw lookupError
      let wordId = existing?.id
      if (wordId) {
        const { error: updateError } = await supabase.from('words').update({ pronunciation: spoken, syllable_count: syllableCount, difficulty, emoji: cleanEmoji, review_status: 'approved', reviewed_at: new Date().toISOString(), reviewed_by: profile?.id ?? null }).eq('id', wordId)
        if (updateError) throw updateError
      } else {
        const { data, error } = await supabase.from('words').insert({ display_text: normalized, normalized_text: normalized, pronunciation: spoken, syllable_count: syllableCount, difficulty, emoji: cleanEmoji, review_status: 'approved', reviewed_at: new Date().toISOString(), reviewed_by: profile?.id ?? null, source_note: 'เพิ่มผ่านระบบคลังคำ' }).select('id').single()
        if (error) throw error
        wordId = data.id
      }
      const { error: linkError } = await supabase.from('word_skills').upsert({ skill_id: skillId, word_id: wordId }, { onConflict: 'word_id,skill_id' })
      if (linkError) throw linkError
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['vocabulary-by-skill'] }); closeCreate(); setMessage('เพิ่มคำและผูกกับทักษะเรียบร้อย') },
  })
  const updateWord = useMutation({
    mutationFn: async ({ id, display, pronunciation, emoji, reviewStatus, imageFile, clearImage, currentImagePath }: { id: string; display: string; pronunciation: string; emoji: string; reviewStatus: WordReviewStatus; imageFile: File | null; clearImage: boolean; currentImagePath: string | null | undefined }) => {
      const normalized = display.trim()
      let nextImagePath = clearImage ? null : (currentImagePath ?? null)
      if (imageFile) {
        nextImagePath = await uploadWordImage(id, imageFile)
      }
      const { error } = await supabase.from('words').update({
        display_text: normalized,
        normalized_text: normalized,
        pronunciation: pronunciation.trim() || null,
        emoji: emoji.trim() || null,
        image_path: nextImagePath,
        review_status: reviewStatus,
        reviewed_at: new Date().toISOString(),
        reviewed_by: profile?.id ?? null,
      }).eq('id', id)
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['vocabulary-by-skill'] }); setEditingWord(null); setMessage('บันทึกคำ คำอ่าน และภาพประกอบแล้ว') },
  })
  const approveWord = useMutation({
    mutationFn: async (wordId: string) => {
      const { error } = await supabase.from('words').update({ review_status: 'approved', reviewed_at: new Date().toISOString(), reviewed_by: profile?.id ?? null }).eq('id', wordId)
      if (error) throw error
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: ['vocabulary-by-skill'] }); setMessage('อนุมัติคำศัพท์เรียบร้อย') },
  })

  const handleCreate = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = new FormData(event.currentTarget); createWord.mutate({ skillId: String(form.get('skill')), display: String(form.get('display')), pronunciation: String(form.get('pronunciation')), syllableCount: Number(form.get('syllableCount')), difficulty: Number(form.get('difficulty')), emoji: createEmoji }) }
  const handleUpdate = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); if (!editingWord) return; const form = new FormData(event.currentTarget); updateWord.mutate({ id: editingWord.id, display: String(form.get('display')), pronunciation: String(form.get('pronunciation')), emoji: editEmoji, reviewStatus: String(form.get('reviewStatus')) as WordReviewStatus, imageFile: editImageFile, clearImage: clearEditImage, currentImagePath: editingWord.image_path }) }

  return <>
    <PageHeader eyebrow="เนื้อหาการประเมิน" title="คลังคำและคำอ่าน" description="ตรวจคำที่ผูกกับทักษะตามแบบเรียนเร็วใหม่ (ตอนต้น ตอนกลาง และตอนปลาย) เติมคำอ่าน และเพิ่มภาพประกอบสำหรับผู้เรียน" action={canManage ? <Button onClick={() => openCreate()}><Plus size={18} /> เพิ่มคำใหม่</Button> : undefined} />
    {message && <Notice tone="success">{message}</Notice>}
    <section className="vocabulary-summary">
      <div><BookType /><span><strong>{allWords.length.toLocaleString('th-TH')}</strong> รายการคำในทักษะ</span></div>
      <div className={missingPronunciation ? 'vocabulary-summary__warning' : ''}><Volume2 /><span><strong>{missingPronunciation.toLocaleString('th-TH')}</strong> รายการยังไม่มีคำอ่าน</span></div>
      <div className={pendingReviewCount ? 'vocabulary-summary__warning' : ''}><CheckCircle2 /><span><strong>{pendingReviewCount.toLocaleString('th-TH')}</strong> รายการรอตรวจทาน</span></div>
      <div><ImageIcon /><span><strong>{withVisualsCount.toLocaleString('th-TH')}</strong> รายการมีภาพ/ไอคอนประกอบ</span></div>
    </section>
    <section className="toolbar">
      <label className="search-box"><Search size={19} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="ค้นหาคำหรือคำอ่าน" /></label>
      <select value={skillFilter} onChange={(event) => setSkillFilter(event.target.value)}><option value="all">ทุกทักษะ ({skills.data?.length ?? 0} บท)</option>{skills.data?.map((skill) => <option key={skill.id} value={skill.id}>{skill.code} · {skill.name}</option>)}</select>
      <select className="syllable-filter" aria-label="กรองจำนวนพยางค์" value={syllableFilter} onChange={(event) => setSyllableFilter(event.target.value)}><option value="all">ทุกจำนวนพยางค์</option><option value="1">คำ 1 พยางค์</option><option value="2">คำ 2 พยางค์</option></select>
      <select className="syllable-filter" aria-label="กรองสถานะตรวจทาน" value={reviewFilter} onChange={(event) => setReviewFilter(event.target.value as 'all' | WordReviewStatus)}>
        <option value="all">ทุกสถานะตรวจทาน</option>
        <option value="approved">ตรวจทานแล้ว</option>
        <option value="pending">รอตรวจทาน</option>
        <option value="needs_fix">ต้องแก้ไข</option>
      </select>
    </section>
    {skills.isLoading || wordLinks.isLoading ? <LoadingState /> : sections.length ? <section className="vocabulary-sections">{sections.map(({ skill, words }) => <article className="vocabulary-section" key={skill.id}>
      <header><div><span>{skill.code}</span><div><small>{skill.level_code} · {skill.description}</small><h2>{skill.name}</h2></div></div><div className="vocabulary-section__actions"><strong>{words.length} คำ</strong>{canManage && <button onClick={() => openCreate(skill.id)}><Plus size={15} /> เพิ่มคำในบทนี้</button>}</div></header>
      {words.length ? <div className="word-grid">{words.map((word) => {
        const imgUrl = resolveWordImageUrl(word)
        const status = word.review_status ?? 'approved'
        return <div className="word-card" key={`${skill.id}-${word.id}`}>
          <div>
            <div className="word-card__head">
              {imgUrl ? <img className="word-card__thumb" src={imgUrl} alt="" /> : word.emoji ? <span className="word-card__emoji" aria-hidden="true">{word.emoji}</span> : null}
              <strong>{word.display_text}</strong>
              <span className={`word-status word-status--${status}`}>{REVIEW_STATUS_LABELS[status]}</span>
            </div>
            <small>{word.syllable_count} พยางค์</small>
            <span><Volume2 size={15} /> {word.pronunciation || 'ยังไม่ได้ระบุคำอ่าน'}</span>
          </div>
          {canManage && <div className="word-card__actions">
            {status !== 'approved' && <button title="อนุมัติคำนี้" aria-label={`อนุมัติ ${word.display_text}`} onClick={() => approveWord.mutate(word.id)}><CheckCircle2 size={16} /></button>}
            <button aria-label={`แก้ไข ${word.display_text}`} onClick={() => openEdit(word)}><Pencil size={16} /></button>
          </div>}
        </div>
      })}</div> : <p className="vocabulary-empty">ยังไม่มีคำในทักษะนี้</p>}
    </article>)}</section> : <EmptyState icon={<BookType />} title="ไม่พบคำ" description="ลองเปลี่ยนคำค้นหาหรือเลือกทักษะอื่น" />}

    {showCreate && <Modal title="เพิ่มคำในทักษะ" onClose={() => { if (!createWord.isPending) closeCreate() }}><form className="form-grid" onSubmit={handleCreate}>
      {createWord.error && <div className="form-grid__full"><Notice tone="error">{createWord.error.message}</Notice></div>}
      <div className="form-grid__full info-callout"><BookType size={20} /><span><strong>ขั้นที่ 1 เลือกบทหรือทักษะ</strong><br />จากนั้นกรอกคำ คำอ่าน และภาพ/ไอคอนประกอบ ระบบจะนำคำไปแสดงในบทที่เลือกทันที</span></div>
      <label className="form-grid__full">บท / ทักษะ <span className="required-hint">(จำเป็น)</span><select name="skill" required value={createSkillId} onChange={(event) => setCreateSkillId(event.target.value)}><option value="" disabled>— เลือกบทหรือทักษะก่อน —</option>{skills.data?.map((skill) => <option key={skill.id} value={skill.id}>{skill.code} · {skill.name}</option>)}</select></label>
      <label>คำ<input name="display" required placeholder="เช่น โรงเรียน" /></label><label>คำอ่าน<input name="pronunciation" placeholder="เช่น โรง-เรียน" /></label>
      <label>จำนวนพยางค์<select name="syllableCount" defaultValue="1"><option value="1">1 พยางค์</option><option value="2">2 พยางค์</option></select></label><label>ระดับความยาก<select name="difficulty" defaultValue="1">{[1,2,3,4,5].map((value) => <option key={value} value={value}>ระดับ {value}</option>)}</select></label>
      <div className="form-grid__full">
        <label>ไอคอน / อีโมจิประกอบคำ <input value={createEmoji} onChange={(event) => setCreateEmoji(event.target.value)} placeholder="เช่น 🏫 (เว้นว่างได้)" /></label>
        <div className="emoji-picker">{QUICK_WORD_EMOJIS.slice(0, 22).map((item) => <button type="button" key={item} className={createEmoji === item ? 'is-selected' : ''} onClick={() => setCreateEmoji(createEmoji === item ? '' : item)}>{item}</button>)}</div>
      </div>
      <div className="form-actions form-grid__full"><Button type="button" variant="ghost" disabled={createWord.isPending} onClick={closeCreate}>ยกเลิก</Button><Button type="submit" disabled={createWord.isPending || !createSkillId}>{createWord.isPending ? 'กำลังบันทึก…' : 'บันทึกคำในทักษะนี้'}</Button></div>
    </form></Modal>}
    {editingWord && <Modal title="แก้ไขคำ คำอ่าน และภาพประกอบ" onClose={() => setEditingWord(null)}><form className="form-grid" onSubmit={handleUpdate}>
      {updateWord.error && <div className="form-grid__full"><Notice tone="error">{updateWord.error.message}</Notice></div>}
      <label>คำ<input name="display" required defaultValue={editingWord.display_text} /></label>
      <label>คำอ่าน<input name="pronunciation" defaultValue={editingWord.pronunciation ?? ''} placeholder="เช่น โรง-เรียน" /></label>
      <label>สถานะตรวจทาน<select name="reviewStatus" defaultValue={editingWord.review_status ?? 'approved'}>
        <option value="approved">ตรวจทานแล้ว</option>
        <option value="pending">รอตรวจทาน</option>
        <option value="needs_fix">ต้องแก้ไข</option>
      </select></label>
      <label>ไอคอน / อีโมจิ<input value={editEmoji} onChange={(event) => setEditEmoji(event.target.value)} placeholder="เช่น 🐶 หรือ 🍎" /></label>
      <div className="form-grid__full">
        <div className="emoji-picker">{QUICK_WORD_EMOJIS.map((item) => <button type="button" key={item} className={editEmoji === item ? 'is-selected' : ''} onClick={() => setEditEmoji(editEmoji === item ? '' : item)}>{item}</button>)}</div>
      </div>
      <div className="form-grid__full word-image-field">
        <label>ภาพประกอบ (PNG/JPG/WebP/SVG ไม่เกิน 2MB)<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={(event) => { setEditImageFile(event.target.files?.[0] ?? null); setClearEditImage(false) }} /></label>
        {(editingWord.image_path && !clearEditImage) && <div className="word-image-preview">
          <img src={getWordImageUrl(editingWord.image_path) ?? ''} alt={editingWord.display_text} />
          <button type="button" onClick={() => { setClearEditImage(true); setEditImageFile(null) }}><Trash2 size={14} /> ลบรูปภาพ</button>
        </div>}
      </div>
      <div className="form-grid__full info-callout"><Volume2 size={20} /><span>หากคำเดียวกันถูกผูกกับหลายทักษะ การแก้ไขนี้จะแสดงผลในทุกทักษะนั้น</span></div>
      <div className="form-actions form-grid__full"><Button type="button" variant="ghost" onClick={() => setEditingWord(null)}>ยกเลิก</Button><Button type="submit" disabled={updateWord.isPending}>{updateWord.isPending ? 'กำลังบันทึก…' : 'บันทึก'}</Button></div>
    </form></Modal>}
  </>
}
