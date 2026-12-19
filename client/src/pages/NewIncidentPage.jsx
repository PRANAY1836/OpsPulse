import { useNavigate } from 'react-router-dom';
import { incidentApi, userApi } from '../api/endpoints.js';
import IncidentForm from '../components/IncidentForm.jsx';
import { useApi } from '../hooks/useApi.js';

export default function NewIncidentPage() {
  const navigate = useNavigate();
  const users = useApi(() => userApi.list(), []);

  async function handleCreate(values) {
    const incident = await incidentApi.create(values);
    navigate(`/incidents/${incident._id}`);
  }

  return (
    <div className="stack narrow">
      <div className="page-header">
        <div>
          <h1>Report an incident</h1>
          <p className="muted">Give the team enough context to start investigating straight away.</p>
        </div>
      </div>
      <div className="card">
        <IncidentForm
          users={users.data || []}
          onSubmit={handleCreate}
          onCancel={() => navigate(-1)}
          submitLabel="Report incident"
        />
      </div>
    </div>
  );
}
