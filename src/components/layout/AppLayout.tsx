import { Outlet, ScrollRestoration } from 'react-router';
import { CoachProvider } from '../coach/CoachContext';
import { PromotionCelebration } from '../division/PromotionCelebration';
import { TourHost } from '../tour/TourHost';
import { useRelief } from '../tribune/useRelief';
import { BottomNav } from './BottomNav';
import { Breadcrumb } from './Breadcrumb';
import { Footer } from './Footer';
import { TopNav } from './TopNav';
import { Wall } from './Wall';

export function AppLayout() {
  useRelief();
  return (
    <CoachProvider>
      <TourHost>
        <div className="fc-app tb-app">
          <Wall />
          <div className="fc-frame">
            <TopNav />
            <Breadcrumb />
            <main>
              <Outlet />
            </main>
            <Footer />
          </div>
          <BottomNav />
          <PromotionCelebration />
          <ScrollRestoration />
        </div>
      </TourHost>
    </CoachProvider>
  );
}
