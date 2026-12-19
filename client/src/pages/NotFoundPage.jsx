import { Link } from 'react-router-dom';
import { EmptyState } from '../components/Feedback.jsx';

export default function NotFoundPage() {
  return (
    <EmptyState title="Page not found">
      The page you are looking for does not exist. <Link to="/">Go to the dashboard</Link>
    </EmptyState>
  );
}
