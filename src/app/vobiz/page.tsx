import { redirect } from 'next/navigation';
import { VOBIZ_ID } from '@/store';

// The pinned Vobiz workspace is an ordinary plan page (id "vobiz"); this address just points to it.
export default function VobizHub() {
  redirect(`/p/${VOBIZ_ID}`);
}
