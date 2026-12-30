namespace SampleProject.Api.Features.Todo;

/// <summary>
/// Sample data loaded once at startup so the overview is not empty on first run.
/// Deadlines are relative to today so the overdue highlight is visible immediately.
/// </summary>
public static class TodoSeedData
{
    public static void Seed(TodoStore store, Func<DateOnly> today)
    {
        var plan = store.Add(
            "Plan the sample project",
            today().AddDays(7),
            "Confirm the API and UI stack, then break the work into milestones.",
            parentId: null)!;

        store.Add("Draft the API design", today().AddDays(3), "Endpoints, DTOs, and validation rules.", plan.Id);
        store.Add("Draft the UI design", today().AddDays(5), null, plan.Id);
        store.Add("Set up the CI pipeline to build, test, and publish the API and UI on every push to main", today().AddDays(-2), "Build and test on every push.", plan.Id);

        store.Add(
            "Review the foundational requirements",
            today().AddDays(-1),
            "Re-read the requirements before starting the next milestone.",
            parentId: null);
    }
}
