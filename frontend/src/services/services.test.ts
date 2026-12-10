import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import MockAdapter from 'axios-mock-adapter'
import { AxiosError, AxiosHeaders } from 'axios'

import api from './api'
import { store } from '../store/store'
import { login, logout } from '../store/userSlice'
import { closeLogin } from '../store/uiSlice'
import { loginWithGoogle, getCurrentUser } from './authService'
import { addFavorite, getFavoriteIds, removeFavorite } from './favoriteService'
import { getProducts, getProductById } from './productService'
import { verifyBodyImage, saveBodyImages } from './bodyService'
import { startTryOn, waitForTryOn, tryOnErrorMessage, failedJobMessage } from './tryonService'
import { testUser } from '../test/utils'

let mock: MockAdapter

beforeEach(() => {
  mock = new MockAdapter(api)
  store.dispatch(logout())
  store.dispatch(closeLogin())
})

afterEach(() => mock.restore())

describe('api interceptor — session หมดอายุ', () => {
  it('401 ระหว่างใช้งาน (login อยู่) → logout และเด้ง LoginModal', async () => {
    store.dispatch(login(testUser))
    mock.onGet('/favorites/ids').reply(401)
    await expect(getFavoriteIds()).rejects.toBeDefined()
    expect(store.getState().user.user).toBeNull()
    expect(store.getState().ui.isLoginOpen).toBe(true)
  })

  it('401 จาก /auth/* ไม่เด้ง modal (เป็น flow ปกติของการเช็ค session)', async () => {
    store.dispatch(login(testUser))
    mock.onGet('/auth/me').reply(401)
    await expect(getCurrentUser()).rejects.toBeDefined()
    expect(store.getState().user.user).toEqual(testUser)
    expect(store.getState().ui.isLoginOpen).toBe(false)
  })

  it('401 ตอนยังไม่ login → ไม่ทำอะไร', async () => {
    mock.onGet('/favorites/ids').reply(401)
    await expect(getFavoriteIds()).rejects.toBeDefined()
    expect(store.getState().ui.isLoginOpen).toBe(false)
  })

  it('500 → ไม่ logout', async () => {
    store.dispatch(login(testUser))
    mock.onGet('/favorites/ids').reply(500)
    await expect(getFavoriteIds()).rejects.toBeDefined()
    expect(store.getState().user.user).toEqual(testUser)
  })

  it('ส่ง cookie ไปด้วย (withCredentials)', () => {
    expect(api.defaults.withCredentials).toBe(true)
  })
})

describe('service → endpoint ถูกต้อง', () => {
  it('loginWithGoogle ส่ง idToken', async () => {
    mock.onPost('/auth/google', { idToken: 'tok' }).reply(200, { user: testUser })
    await expect(loginWithGoogle('tok')).resolves.toEqual({ user: testUser })
  })

  it('favorites add/remove/ids', async () => {
    mock.onPost('/favorites', { product_id: 'p1' }).reply(201)
    mock.onDelete('/favorites/p1').reply(200)
    mock.onGet('/favorites/ids').reply(200, { ids: ['p1'] })
    await addFavorite('p1')
    await removeFavorite('p1')
    await expect(getFavoriteIds()).resolves.toEqual(['p1'])
  })

  it('getProducts / getProductById แกะ field ออกจาก response', async () => {
    mock.onGet('/products').reply(200, { message: 'ok', products: [{ id: 'p1' }] })
    mock.onGet('/products/p1').reply(200, { product: { id: 'p1' } })
    await expect(getProducts()).resolves.toEqual([{ id: 'p1' }])
    await expect(getProductById('p1')).resolves.toEqual({ id: 'p1' })
  })

  it('verifyBodyImage ส่ง FormData และคืน tempKey', async () => {
    mock.onPost('/images/verify/front').reply((config) => {
      expect(config.data).toBeInstanceOf(FormData)
      expect((config.data as FormData).get('image')).toBeInstanceOf(File)
      return [200, { tempKey: 'temp/u/a.png' }]
    })
    await expect(verifyBodyImage('front', new File(['x'], 'a.png', { type: 'image/png' }))).resolves.toBe('temp/u/a.png')
  })

  it('saveBodyImages ส่ง body_id + tempKeys', async () => {
    mock.onPost('/images/body', { body_id: 'b1', tempKeys: { front: 'k' } }).reply(201)
    await expect(saveBodyImages('b1', { front: 'k' })).resolves.toBeUndefined()
  })

  it('startTryOn', async () => {
    mock.onPost('/tryon').reply(202, { id: 'j1', status: 'PENDING' })
    await expect(startTryOn({ view: 'front', source: { type: 'body' }, items: [{ product_id: 'p1' }] })).resolves.toEqual({ id: 'j1', status: 'PENDING' })
  })
})

describe('tryonService helpers', () => {
  it('tryOnErrorMessage ใช้ข้อความจาก backend ถ้ามี', () => {
    const err = new AxiosError('x', '429', undefined, undefined, {
      status: 429, data: { message: 'ใช้ครบโควตาลองเสื้อวันนี้แล้ว' }, statusText: '', headers: {}, config: { headers: new AxiosHeaders() },
    })
    expect(tryOnErrorMessage(err)).toBe('ใช้ครบโควตาลองเสื้อวันนี้แล้ว')
    expect(tryOnErrorMessage(new Error('boom'))).toBe('สร้างภาพไม่สำเร็จ กรุณาลองใหม่อีกครั้ง')
  })

  it.each([
    ['FAL_INVALID_INPUT', /ตรวจสอบรูปไม่ผ่าน/],
    ['BFL_MODERATED', /ตรวจสอบรูปไม่ผ่าน/],
    ['BFL_TIMEOUT', /นานเกินไป/],
    [null, /สร้างภาพไม่สำเร็จ/],
  ])('failedJobMessage(%s)', (code, expected) => {
    expect(failedJobMessage(code)).toMatch(expected)
  })

  describe('waitForTryOn (poll ทุก 2 วินาที)', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    it('poll จนสถานะไม่ใช่ PENDING', async () => {
      mock.onGet('/tryon/j1').replyOnce(200, { id: 'j1', status: 'PENDING' }).onGet('/tryon/j1').replyOnce(200, { id: 'j1', status: 'SUCCESS' })
      const promise = waitForTryOn('j1', new AbortController().signal)
      await vi.advanceTimersByTimeAsync(4100)
      await expect(promise).resolves.toMatchObject({ status: 'SUCCESS' })
      expect(mock.history.get).toHaveLength(2)
    })

    it('ยกเลิกระหว่างรอ → AbortError และหยุด poll', async () => {
      const controller = new AbortController()
      const promise = waitForTryOn('j1', controller.signal)
      const assertion = expect(promise).rejects.toMatchObject({ name: 'AbortError' })
      controller.abort()
      await vi.advanceTimersByTimeAsync(2100)
      await assertion
      expect(mock.history.get).toHaveLength(0)
    })

    it('เกิน 4 นาที → TimeoutError', async () => {
      mock.onGet('/tryon/j1').reply(200, { id: 'j1', status: 'PENDING' })
      const promise = waitForTryOn('j1', new AbortController().signal)
      const assertion = expect(promise).rejects.toMatchObject({ name: 'TimeoutError' })
      await vi.advanceTimersByTimeAsync(4 * 60 * 1000 + 2100)
      await assertion
    })
  })
})
