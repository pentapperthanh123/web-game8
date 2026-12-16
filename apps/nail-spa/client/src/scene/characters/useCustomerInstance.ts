import { useEffect, useState } from 'react';
import type { CustomerPoseName } from '@shared/constants/scene';
import { createCustomerInstance, type CustomerInstance } from '../../core/customerModel';

export interface CustomerState {
  instance: CustomerInstance | null;
  /** True once loading finished without a GLB: the station shows its procedural guest. */
  isMissing: boolean;
}

/** One posed customer per station (each station owns its own skinned copy). */
export function useCustomerInstance(pose: CustomerPoseName): CustomerState {
  const [state, setState] = useState<CustomerState>({ instance: null, isMissing: false });

  useEffect(() => {
    let isCancelled = false;
    void createCustomerInstance(pose).then((instance) => {
      if (!isCancelled) setState({ instance, isMissing: !instance });
    });
    return () => {
      isCancelled = true;
    };
  }, [pose]);

  return state;
}
