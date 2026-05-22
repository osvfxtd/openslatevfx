export type JobOpening = {
  id: number;
  title: string;
  department: string;
  location: string;
  type: string;
  description: string;
  responsibilities: string[];
  skills_required: string[];
  is_active: boolean;
  created_at: string;
};
