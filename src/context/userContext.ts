import { createContext } from 'react';

interface Props {
  locationPermission: boolean;
  setLocationPermission: (locationPermission: boolean) => void;
}

const defaultAuthProps: Props = {
  locationPermission: false,
  setLocationPermission: () => {},
};

const UserContext = createContext<Props>(defaultAuthProps);

export default UserContext;
