import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import RegisterPage from './RegisterPage'
import api from '../../../services/api'
import { currentLocation, renderPage } from '../../../test/utils'

let mock: MockAdapter
beforeEach(() => { mock = new MockAdapter(api) })
afterEach(() => mock.restore())

const pdf = new File(['x'], 'doc.pdf', { type: 'application/pdf' })
const fileInput = (c: HTMLElement) => c.querySelector<HTMLInputElement>('input[type=file]')!
const submit = () => userEvent.click(screen.getByRole('button', { name: 'ส่งใบสมัคร' }))
const open = async () => {
  const { container } = renderPage(<RegisterPage />, { path: '/register' })
  const fill = (name: string, value: string) => userEvent.type(container.querySelector(`input[name=${name}]`)!, value)
  await fill('brand_name', 'ร้านใหม่')
  await fill('store_url', 'https://shop.test')
  await fill('owner_name', 'เจ้าของ')
  await fill('email', 'owner@test.com')
  return container
}

describe('RegisterPage', () => {
  it('ไม่แนบเอกสาร → แจ้งเตือน ไม่ส่ง', async () => {
    await open()
    await submit()
    expect(screen.getByText(/กรุณาแนบไฟล์ทะเบียนพาณิชย์/)).toBeInTheDocument()
    expect(mock.history.post).toHaveLength(0)
  })

  it.each([
    ['ชนิดไฟล์ไม่รองรับ', new File(['x'], 'a.gif', { type: 'image/gif' }), 'รองรับเฉพาะ PDF, JPG, PNG'],
    ['ไฟล์เกิน 5MB', new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'a.pdf', { type: 'application/pdf' }), 'ไฟล์ต้องไม่เกิน 5MB'],
  ])('%s → แจ้งเตือน', async (_label, file, message) => {
    const container = await open()
    fireEvent.change(fileInput(container), { target: { files: [file] } })
    expect(screen.getByText(message)).toBeInTheDocument()
  })

  it('ส่งสำเร็จ → แสดงอีเมลที่สมัคร แล้วกลับหน้าหลัก', async () => {
    mock.onPost('/brands/register').reply(201, {})
    const container = await open()
    await userEvent.upload(fileInput(container), pdf)
    await submit()
    expect(await screen.findByRole('dialog')).toHaveTextContent('owner@test.com')
    const form = mock.history.post[0].data as FormData
    expect(form.get('brand_name')).toBe('ร้านใหม่')
    expect(form.get('ebiz_registration')).toBeInstanceOf(File)
    await userEvent.click(screen.getByRole('button', { name: 'กลับสู่หน้าหลัก' }))
    expect(currentLocation().pathname).toBe('/')
  })

  it('อีเมลซ้ำ (409) → ต้องบอกว่าอีเมลซ้ำ', async () => {
    mock.onPost('/brands/register').reply(409, { error: 'dup', fields: ['email'] })
    const container = await open()
    await userEvent.upload(fileInput(container), pdf)
    await submit()
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('อีเมลนี้ถูกใช้สมัครไปแล้ว')
  })

  it('error จาก backend → ต้องแสดงข้อความของ backend', async () => {
    mock.onPost('/brands/register').reply(400, { error: 'ลิงก์ร้านไม่ถูกต้อง' })
    const container = await open()
    await userEvent.upload(fileInput(container), pdf)
    await submit()
    expect(await screen.findByRole('alert')).toHaveTextContent('ลิงก์ร้านไม่ถูกต้อง')
  })
})
