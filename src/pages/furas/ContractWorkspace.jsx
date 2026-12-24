import React from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { useAccess } from '../../context/AuthContext';
import { contractListOrigin } from '../../data/workspaceNavigation';
import { useAr } from '../../utils/useAr';
import RecordDialog from '../../components/record/RecordDialog';
import FurasContracts from './FurasContracts';
import FurasContract from './FurasContract';

export default function ContractWorkspace() {
  const loc = useLocation();
  const { no } = useParams();
  const { can } = useAccess();
  const { L } = useAr();
  const origin = contractListOrigin(loc, can);
  if (no && !origin) return <FurasContract />;

  return (
    <>
      <FurasContracts backgroundParams={origin ? new URLSearchParams(origin.search) : null} />
      {origin && <RecordDialog title={L('تفاصيل العقد', 'Contract details')} record={FurasContract} />}
    </>
  );
}
