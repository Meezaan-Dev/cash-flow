export interface SavingsGoal {
	id: string;
	userId: string;
	name: string;
	accountId: string;
	targetAmount: number;
	allocatedAmount: number;
	targetDate?: string;
}

export const totalGoalAllocation = (goals: SavingsGoal[], accountId: string): number =>
	goals.filter((goal) => goal.accountId === accountId)
		.reduce((sum, goal) => sum + Math.round(goal.allocatedAmount * 100), 0) / 100;
