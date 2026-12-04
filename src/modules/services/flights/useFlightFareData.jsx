import { useEffect, useRef, useState } from 'react';
import { servicesApi } from '../api.js';
import { createFlightFareLoader } from './flight-fare-loader.js';

export function useFlightFareData(onOfferUpdated) {
  const [records, setRecords] = useState({});
  const updated = useRef(onOfferUpdated); updated.current = onOfferUpdated;
  const loader = useRef(null);
  const getLoader = () => loader.current ||= createFlightFareLoader(servicesApi, setRecords, offer => updated.current?.(offer));
  getLoader();
  useEffect(() => {
    // Recreate after Strict Mode's effect cleanup as well as on a real mount.
    const current = getLoader();
    return () => { current.dispose(); if (loader.current === current) loader.current = null; };
  }, []);
  const load = useRef((tier, options) => getLoader().load(tier, options)).current;
  const preload = useRef(tiers => tiers.forEach(tier => { getLoader().load(tier).catch(() => {}); })).current;
  return { records, load, preload };
}
