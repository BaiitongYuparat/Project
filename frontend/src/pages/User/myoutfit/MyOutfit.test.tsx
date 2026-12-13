import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import MockAdapter from 'axios-mock-adapter'

import MyOutfitPage from './MyOutfit'
import api from '../../../services/api'
import { addLook, type SavedLook } from '../../../store/tryonSlice'
import { currentLocation, makeProduct, renderPage, testUser } from '../../../test/utils'

let mock: MockAdapter
const look: SavedLook = {
  id: 'l1', name: 'ลุคทำงาน', created_at: '2026-01-01T00:00:00Z', mode: 'model', subjectKey: 'model:m1', subjectName: 'พิม', angle: 'front',
  items: [{ product_id: 'p1', color_id: null }], resultId: 't1',
}
const job = { id: 't1', status: 'SUCCESS', error_code: null, view: 'front', image_url: 'https://img.test/r.png', created_at: '2026-01-01T00:00:00Z' }

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  mock = new MockAdapter(api)
  mock.onGet('/products').reply(200, { products: [makeProduct('p1', { name: 'เสื้อขาว' }), makeProduct('p2', { name: 'กางเกง' })] })
  mock.onGet('/favorites/ids').reply(200, { ids: ['p1'] })
  mock.onGet('/tryon/t1').reply(200, job)
})
afterEach(() => mock.restore())

const withLook = (store: { dispatch: (a: ReturnType<typeof addLook>) => unknown }) => store.dispatch(addLook({ userId: testUser.id, look }))

describe('MyOutfitPage', () => {
  it('แสดงเฉพาะสินค้าที่ถูกใจ และกดลองใส่ได้', async () => {
    renderPage(<MyOutfitPage />, { user: testUser, path: '/my-outfit' })
    const card = await screen.findByRole('article')
    expect(card).toHaveTextContent('เสื้อขาว')
    await userEvent.click(within(card).getByRole('button', { name: 'ลองใส่' }))
    expect(currentLocation()).toEqual({ pathname: '/tryon', state: { productId: 'p1' } })
  })

  it('แท็บลุค: ยังไม่ login → ชวน login, ไม่มีลุค → ข้อความว่าง', async () => {
    const guest = renderPage(<MyOutfitPage />)
    await userEvent.click(await screen.findByRole('tab', { name: /^ลุค(?! AI)/ }))
    await userEvent.click(screen.getByRole('button', { name: 'เข้าสู่ระบบ' }))
    expect(guest.store.getState().ui.isLoginOpen).toBe(true)
    guest.unmount()

    renderPage(<MyOutfitPage />, { user: testUser })
    await userEvent.click(await screen.findByRole('tab', { name: /^ลุค(?! AI)/ }))
    expect(screen.getByText('ยังไม่มีลุคที่บันทึกไว้')).toBeInTheDocument()
  })

  it('แท็บลุค: แสดงลุคที่บันทึกไว้', async () => {
    renderPage(<MyOutfitPage />, { user: testUser, setup: withLook })
    await userEvent.click(await screen.findByRole('tab', { name: /^ลุค(?! AI)/ }))
    expect(await screen.findByText('ลุคทำงาน')).toBeInTheDocument()
  })

  it('ประวัติการลอง: แสดงเฉพาะงานที่มีภาพ เปิดดูและปิดด้วย Esc', async () => {
    mock.onGet('/tryon').reply(200, [job, { ...job, id: 't2', image_url: null }])
    renderPage(<MyOutfitPage />, { user: testUser })
    await userEvent.click(screen.getByRole('tab', { name: /ประวัติการลอง/ }))
    const items = await screen.findAllByRole('img', { name: /ภาพลอง/ })
    expect(items).toHaveLength(1)
    await userEvent.click(items[0])
    expect(screen.getByRole('dialog', { name: 'ภาพที่เคยลอง' })).toBeInTheDocument()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('ประวัติการลอง: โหลดไม่สำเร็จ → แจ้ง ไม่ใช่บอกว่าไม่มีประวัติ', async () => {
    mock.onGet('/tryon').reply(500)
    renderPage(<MyOutfitPage />, { user: testUser })
    await userEvent.click(screen.getByRole('tab', { name: /ประวัติการลอง/ }))
    await waitFor(() => expect(screen.getByText('โหลดประวัติไม่สำเร็จ')).toBeInTheDocument())
  })
})
