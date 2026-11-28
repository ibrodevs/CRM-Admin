import { createContext, useContext } from 'react';
export const EntityCreationContext = createContext(null);
export const useEntityCreation = () => useContext(EntityCreationContext);
