import express from 'express'
import { getBodyData, getBodyDataById, createBody, updateBody , deleteBody} from '../controllers/body'
import { authMiddleware } from '../middlewares/auth'
import { requireConsent } from "../middlewares/requireConsent";
const router = express.Router()




router.get('/', authMiddleware,getBodyData)
router.get('/latest',authMiddleware, getBodyDataById)
router.post('/', authMiddleware, requireConsent("body_data"), createBody)
router.put('/',authMiddleware, requireConsent("body_data"), updateBody)
// ต้องระบุ id ของแถวที่จะลบ — เดิมเป็น DELETE / ทำให้ลบสัดส่วนทุกแถวของผู้ใช้
router.delete('/:id', authMiddleware, deleteBody)

export default router