import { describe, it, expect } from 'vitest'

import userReducer, { login, logout, setAuthChecked } from './userSlice'
import bodyReducer, { setBody } from './bodySlice'
import bodyTypeReducer, { setBodyType } from './bodyTypeSlice'
import uiReducer, { openLogin, closeLogin, setSelectedShop, setSuspendedAppeal, clearSuspendedAppeal } from './uiSlice'
import tryonReducer, { addLook, removeLook, clearUserData, saveSession, MAX_LOOKS_PER_USER, type SavedLook, type TryOnSession } from './tryonSlice'
import { testUser } from '../test/utils'

const look = (id: string): SavedLook => ({
  id, name: id, created_at: '', mode: 'model', subjectKey: 'm1', subjectName: 'M', angle: 'front', items: [], resultId: 'r',
})

describe('userSlice', () => {
  it('login / logout / setAuthChecked', () => {
    let state = userReducer(undefined, login(testUser))
    expect(state.user).toEqual(testUser)
    state = userReducer(state, setAuthChecked())
    expect(state.authChecked).toBe(true)
    state = userReducer(state, logout())
    expect(state.user).toBeNull()
    expect(state.authChecked).toBe(true)
  })
})

describe('logout ล้างข้อมูลส่วนตัว', () => {
  it('bodySlice และ bodyTypeSlice กลับเป็นค่าเริ่มต้นเมื่อ logout', () => {
    const body = bodyReducer(undefined, setBody({ height: 160, weight: 50, chest: null, waist: null, hips: null }))
    expect(body.body).not.toBeNull()
    expect(bodyReducer(body, logout()).body).toBeNull()

    const bt = bodyTypeReducer(undefined, setBodyType({ id: '1', user_id: 'u', body_type: 'PEAR', description: null, analyzed_at: '' }))
    expect(bodyTypeReducer(bt, logout()).bodyType).toBeNull()
  })
})

describe('uiSlice', () => {
  it('เปิด/ปิด login modal', () => {
    const opened = uiReducer(undefined, openLogin())
    expect(opened.isLoginOpen).toBe(true)
    expect(uiReducer(opened, closeLogin()).isLoginOpen).toBe(false)
  })

  it('ร้านที่เลือกจำไว้ใน sessionStorage, ค่าว่าง = all', () => {
    const state = uiReducer(undefined, setSelectedShop('brand-9'))
    expect(state.selectedShopId).toBe('brand-9')
    expect(sessionStorage.getItem('selectedShopId')).toBe('brand-9')
    expect(uiReducer(state, setSelectedShop('')).selectedShopId).toBe('all')
  })

  it('เก็บ/ล้างคำร้องล่าสุดของบัญชีที่ถูกระงับ', () => {
    const appeal = { id: 'a', status: 'PENDING' } as never
    const state = uiReducer(undefined, setSuspendedAppeal(appeal))
    expect(state.latestAppeal).toEqual(appeal)
    expect(uiReducer(state, clearSuspendedAppeal()).latestAppeal).toBeNull()
  })
})

describe('tryonSlice', () => {
  it('ลุคใหม่อยู่บนสุด และเก็บไม่เกิน MAX_LOOKS_PER_USER', () => {
    let state = tryonReducer(undefined, { type: 'init' })
    for (let i = 0; i < MAX_LOOKS_PER_USER + 5; i++) {
      state = tryonReducer(state, addLook({ userId: 'u1', look: look(`l${i}`) }))
    }
    expect(state.looksByUser.u1).toHaveLength(MAX_LOOKS_PER_USER)
    expect(state.looksByUser.u1[0].id).toBe(`l${MAX_LOOKS_PER_USER + 4}`)
  })

  it('ลุคแยกตามผู้ใช้ และลบได้ทีละอัน', () => {
    let state = tryonReducer(undefined, addLook({ userId: 'u1', look: look('a') }))
    state = tryonReducer(state, addLook({ userId: 'u2', look: look('b') }))
    state = tryonReducer(state, removeLook({ userId: 'u1', lookId: 'a' }))
    expect(state.looksByUser.u1).toEqual([])
    expect(state.looksByUser.u2).toHaveLength(1)
  })

  it('clearUserData (ลบบัญชี) ล้างลุคและ session ของ user นั้นเท่านั้น', () => {
    const session = { userId: 'u1' } as TryOnSession
    let state = tryonReducer(undefined, saveSession(session))
    state = tryonReducer(state, addLook({ userId: 'u1', look: look('a') }))
    state = tryonReducer(state, addLook({ userId: 'u2', look: look('b') }))
    state = tryonReducer(state, clearUserData('u1'))
    expect(state.session).toBeNull()
    expect(state.looksByUser.u1).toBeUndefined()
    expect(state.looksByUser.u2).toHaveLength(1)
  })

  it('clearUserData ของคนอื่นไม่แตะ session ปัจจุบัน', () => {
    const state = tryonReducer(tryonReducer(undefined, saveSession({ userId: 'u1' } as TryOnSession)), clearUserData('u2'))
    expect(state.session?.userId).toBe('u1')
  })
})
