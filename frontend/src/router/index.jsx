import { createBrowserRouter } from 'react-router-dom';
import Layout from '../components/common/Layout';
import Home from '../pages/Home';
import Shipments from '../pages/Shipments';
import ShipmentDetail from '../pages/ShipmentDetail';
import RegisterShipment from '../pages/RegisterShipment';
import NotFound from '../pages/NotFound';

const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <Home /> },
      {
        path: 'envios',
        element: <Shipments />,
        children: [{ path: ':id', element: <ShipmentDetail /> }],
      },
      { path: 'registro', element: <RegisterShipment /> },
      { path: '*', element: <NotFound /> },
    ],
  },
]);

export default router;
