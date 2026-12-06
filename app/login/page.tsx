import { AuthForm } from '@/components/auth';

export default async function Page({ searchParams }: { searchParams: Promise<{ erreur?: string }> }) {
	const { erreur } = await searchParams;
	const initialMessage = erreur === 'acces'
		? 'Vous ne pouvez pas accéder à l’application pour le moment. Vérifiez votre connexion ou contactez l’administrateur.'
		: erreur === 'lien' ? 'Ce lien est invalide ou a expiré. Demandez un nouveau lien de réinitialisation.' : '';
	return <AuthForm mode="login" initialMessage={initialMessage} />;
}
