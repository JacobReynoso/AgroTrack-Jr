import { createBrowserRouter } from 'react-router-dom';
import Layout from '../components/common/Layout';
import RequireAuth from '../components/auth/RequireAuth';
import Login from '../pages/Login';
import SignUp from '../pages/SignUp';
import Home from '../pages/Home';
import Shipments from '../pages/Shipments';
import ShipmentDetail from '../pages/ShipmentDetail';
import RegisterShipment from '../pages/RegisterShipment';
import EditShipment from '../pages/EditShipment';
import NotFound from '../pages/NotFound';

const router = createBrowserRouter([
  { path: '/login', element: <Login /> },
  { path: '/crear-cuenta', element: <SignUp /> },
  {
    element: <RequireAuth />,
    children: [
      {
        path: '/',
        element: <Layout />,
        children: [
          { index: true, element: <Home /> },
          { path: 'envios/nuevo', element: <RegisterShipment /> },
          {
            path: 'envios',
            element: <Shipments />,
            children: [{ path: ':id', element: <ShipmentDetail /> }],
          },
          {
            element: <RequireAuth roles={['ADMIN']} />,
            children: [{ path: 'envios/:id/editar', element: <EditShipment /> }],
          },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
]);

export default router;
