const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const {
  listDashboards,
  getDashboardById,
  createDashboard,
  updateDashboard,
  deleteDashboard,
  getFilterOptions,
  queryDashboardData
} = require('../controllers/dashboardsController');

router.use(authMiddleware);

router.get('/', listDashboards);
router.get('/filter-options', getFilterOptions);
router.post('/query', queryDashboardData);
router.get('/:id', getDashboardById);
router.post('/', createDashboard);
router.patch('/:id', updateDashboard);
router.delete('/:id', deleteDashboard);

module.exports = router;
