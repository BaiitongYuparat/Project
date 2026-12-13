import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import AIPromptManagement from './AI_PromptManagement'
import { extractPlaceholders, toDraft, validateDraft } from './usePromptDraft'
import api from '../../../services/api'
import { renderPage } from '../../../test/utils'
import type { AIPrompt, AIPromptVariable } from '../../../types/prompt'

const variable = (name: string, over = {}): AIPromptVariable => ({ name, label: name, required: true, type: 'text', ...over })
const prompt = (over: Partial<AIPrompt> = {}): AIPrompt => ({
  id: 'p1', key: 'MIX_AND_MATCH', name: 'จับคู่ชุด', description: null, status: 'PUBLISHED', published_version: 2, has_unpublished_changes: false,
  system_prompt: 'คุณคือสไตลิสต์', user_prompt_template: 'จับคู่ {{items}}', variables: [variable('items')], model: 'gemini-2.5-flash',
  temperature: 0, max_output_tokens: 2048, response_format: 'JSON', response_schema: null, updated_by: null, created_at: '2026-01-01', updated_at: '2026-01-01', ...over,
})
const version = (n: number) => ({ id: `v${n}`, version: n, snapshot: toDraft(prompt({ user_prompt_template: `รุ่น ${n} {{items}}` })), change_note: `โน้ต ${n}`, created_by: null, created_at: '2026-01-01' })

let mock: MockAdapter
beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mock = new MockAdapter(api)
})
afterEach(() => mock.restore())

const url = '/admin/ai-prompts/p1'
const click = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }))
const template = () => screen.getByLabelText(/User prompt template/)
const setTemplate = (value: string) => fireEvent.change(template(), { target: { value } })
const openEditor = async (over: Partial<AIPrompt> = {}) => {
  mock.onGet('/admin/ai-prompts').reply(200, [prompt(over)])
  renderPage(<AIPromptManagement />)
  await userEvent.click(await screen.findByRole('button', { name: 'แก้ไข prompt' }))
}

describe('validateDraft', () => {
  it('นับตัวแปรทั้งใน {{x}} และ {{#if x == ..}} ไม่นับ {{else}}', () => {
    expect(extractPlaceholders('{{a}} {{#if b == X}}1{{else}}{{ a }}{{/if}}')).toEqual(['a', 'b'])
  })

  it('template ว่าง / ตัวแปรบังคับหาย / placeholder ไม่ได้ประกาศ / ตัวแปรรูปไม่ต้องอยู่ใน template', () => {
    const draft = toDraft(prompt({ variables: [variable('items'), variable('photo', { type: 'image' }), variable('opt', { required: false })] }))
    expect(validateDraft({ ...draft, user_prompt_template: ' ' })).toMatchObject({ isValid: false, missingRequiredVariables: ['items'] })
    expect(validateDraft({ ...draft, user_prompt_template: '{{other}}' })).toMatchObject({ isValid: true, missingRequiredVariables: ['items'], undefinedPlaceholders: ['other'] })
    expect(validateDraft(draft)).toMatchObject({ isValid: true, missingRequiredVariables: [], undefinedPlaceholders: [] })
  })
})

describe('แก้ไขและเผยแพร่', () => {
  it('แก้ → ต้องบันทึกก่อนเผยแพร่ → เผยแพร่ต้องมีหมายเหตุ', async () => {
    await openEditor()
    expect(screen.getByRole('button', { name: 'บันทึกฉบับร่าง' })).toBeDisabled()
    setTemplate('ใหม่ {{items}}')
    expect(screen.getByRole('button', { name: 'เผยแพร่' })).toBeDisabled()

    const saved = prompt({ user_prompt_template: 'ใหม่ {{items}}', has_unpublished_changes: true })
    mock.onPut(`${url}/draft`).reply(200, saved)
    await click('บันทึกฉบับร่าง')
    expect(await screen.findByText(/บันทึกฉบับร่างเรียบร้อย/)).toBeInTheDocument()
    expect(JSON.parse(mock.history.put[0].data)).toMatchObject({ user_prompt_template: 'ใหม่ {{items}}', model: 'gemini-2.5-flash' })

    await click('เผยแพร่')
    await click('ยืนยันเผยแพร่')
    expect(screen.getByText(/อย่างน้อย 3 ตัวอักษร/)).toBeInTheDocument()
    expect(mock.history.post).toHaveLength(0)
    await userEvent.type(screen.getByLabelText(/หมายเหตุการเปลี่ยนแปลง/), 'ปรับคำ')
    mock.onPost(`${url}/publish`).reply(200, { prompt: { ...saved, published_version: 3, has_unpublished_changes: false }, version: version(3) })
    await click('ยืนยันเผยแพร่')
    expect(await screen.findByText('เผยแพร่ prompt v3 เรียบร้อย')).toBeInTheDocument()
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ change_note: 'ปรับคำ' })
  })

  it('ลบตัวแปรบังคับออก → บันทึกไม่ได้ ไม่ยิง API', async () => {
    await openEditor()
    setTemplate('ไม่มีตัวแปร')
    await click('บันทึกฉบับร่าง')
    expect(screen.getByRole('alert')).toHaveTextContent('ตัวแปรบังคับยังไม่ถูกใช้ใน prompt: items')
    expect(mock.history.put).toHaveLength(0)
  })

  it('บันทึกไม่สำเร็จ → แสดงเหตุผล ข้อความที่แก้ไม่หาย', async () => {
    await openEditor()
    setTemplate('แก้ {{items}}')
    mock.onPut(`${url}/draft`).reply(400, { error: 'model ไม่ถูกต้อง' })
    await click('บันทึกฉบับร่าง')
    expect(await screen.findByRole('alert')).toHaveTextContent('model ไม่ถูกต้อง')
    expect(template()).toHaveValue('แก้ {{items}}')
  })

  it('ปิดทั้งที่ยังไม่บันทึก → ถามก่อน', async () => {
    await openEditor()
    setTemplate('แก้ {{items}}')
    await userEvent.keyboard('{Escape}')
    expect(screen.getByText('ทิ้งการแก้ไข?')).toBeInTheDocument()
    await click('ทิ้งการแก้ไข')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })
})

describe('ประวัติเวอร์ชัน', () => {
  const openHistory = async () => {
    await openEditor()
    mock.onGet(`${url}/versions`).reply(200, [version(2), version(1)])
    await click('ประวัติเวอร์ชัน')
    await screen.findByText('โน้ต 1')
  }

  it('เวอร์ชันที่ใช้อยู่กดเปลี่ยนไม่ได้ / ดู snapshot ได้', async () => {
    await openHistory()
    const current = within(screen.getByText('v2', { selector: 'td span' }).closest('tr')!)
    expect(current.getByText('ใช้งานอยู่')).toBeInTheDocument()
    expect(current.queryByRole('button', { name: 'ใช้งาน' })).not.toBeInTheDocument()
    await userEvent.click(current.getByRole('button', { name: 'ดู snapshot' }))
    expect(screen.getByText('รุ่น 2 {{items}}')).toBeInTheDocument()
  })

  it('ใช้งานเวอร์ชันเก่า → ยืนยันก่อน และไม่แตะข้อความที่กำลังแก้', async () => {
    await openEditor()
    setTemplate('กำลังแก้ {{items}}')
    mock.onGet(`${url}/versions`).reply(200, [version(2), version(1)])
    await click('ประวัติเวอร์ชัน')
    await screen.findByText('โน้ต 1')
    mock.onPost(`${url}/versions/v1/activate`).reply(200, prompt({ published_version: 1 }))
    await click('ใช้งาน')
    expect(mock.history.post).toHaveLength(0)
    await click('ใช้งานเวอร์ชันนี้')
    expect(await screen.findByText('เปลี่ยนไปใช้งาน v1 เรียบร้อย')).toBeInTheDocument()
    await click('แก้ไข')
    expect(template()).toHaveValue('กำลังแก้ {{items}}')
  })

  it('ย้อนกลับเป็นฉบับร่าง → โหลดเนื้อหาเก่าลงฟอร์ม / ไม่ยืนยัน → ไม่ยิง', async () => {
    await openHistory()
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    await click('ย้อนกลับเป็นฉบับร่าง')
    expect(mock.history.post).toHaveLength(0)
    confirm.mockReturnValue(true)
    mock.onPost(`${url}/versions/v1/restore`).reply(200, prompt({ user_prompt_template: 'รุ่น 1 {{items}}', has_unpublished_changes: true }))
    await click('ย้อนกลับเป็นฉบับร่าง')
    expect(await screen.findByText('โหลด v1 เป็นฉบับร่างแล้ว')).toBeInTheDocument()
    expect(template()).toHaveValue('รุ่น 1 {{items}}')
  })

  it('โหลดประวัติไม่ได้ → แจ้ง', async () => {
    await openEditor()
    mock.onGet(`${url}/versions`).reply(500, { error: 'ล่ม' })
    await click('ประวัติเวอร์ชัน')
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveTextContent('ล่ม'))
  })
})

describe('หน้ารายการ', () => {
  it('ลบฉบับร่าง → ยืนยันแล้วปุ่มหายไป', async () => {
    mock.onGet('/admin/ai-prompts').reply(200, [prompt({ has_unpublished_changes: true })])
    mock.onDelete(`${url}/draft`).reply(200, prompt())
    renderPage(<AIPromptManagement />)
    await userEvent.click(await screen.findByRole('button', { name: 'ลบฉบับร่าง' }))
    await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'ลบฉบับร่าง' }))
    expect(await screen.findByText(/กลับไปเท่ากับ v2 ที่ใช้งานอยู่$/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'ลบฉบับร่าง' })).not.toBeInTheDocument()
  })
})
