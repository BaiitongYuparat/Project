import type { ReactElement, ReactNode } from 'react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter } from 'react-router-dom'
import { render } from '@testing-library/react'

import userReducer from '../store/userSlice'
import bodyReducer from '../store/bodySlice'
import uiReducer from '../store/uiSlice'
import bodyTypeReducer from '../store/bodyTypeSlice'
import tryonReducer from '../store/tryonSlice'
import type { User } from '../types/user'

export const testUser: User = { id: 'user-1', email: 'u@test.com', name: 'U', gender: 'FEMALE' }

/** store ใหม่ทุกเทสต์ — ไม่ใช้ singleton ของแอป */
export const makeStore = (user: User | null = null) => {
  const store = configureStore({
    reducer: { user: userReducer, body: bodyReducer, ui: uiReducer, bodyType: bodyTypeReducer, tryon: tryonReducer },
  })
  if (user) store.dispatch({ type: 'user/login', payload: user })
  return store
}

export const renderWithProviders = (
  ui: ReactElement,
  { user = null, route = '/' }: { user?: User | null; route?: string } = {},
) => {
  const store = makeStore(user)
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
    </Provider>
  )
  return { store, ...render(ui, { wrapper: Wrapper }) }
}
