namespace Raffle.Models;

public class Guest
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public string? ConnectionId { get; set; }
    public bool HasWon { get; set; }
    public bool IsConnected => ConnectionId != null;
}

public class Prize
{
    public Guid Id { get; init; } = Guid.NewGuid();
    public string Name { get; set; } = "";
    public bool IsUsed { get; set; }
}

public class StateSnapshot
{
    public string GuestId { get; set; } = "";
    public string DisplayName { get; set; } = "";
    public int GuestCount { get; set; }
    public string? CurrentPrizeName { get; set; }
    public string? CurrentWinnerId { get; set; }
    public string? CurrentWinnerName { get; set; }
    public bool RoundActive { get; set; }
    public bool HasWon { get; set; }
}

public class AdminStateSnapshot : StateSnapshot
{
    public List<GuestDto> Guests { get; set; } = [];
    public List<PrizeDto> Prizes { get; set; } = [];
    public string? CurrentPrizeId { get; set; }
    public int EligibleCount { get; set; }
}

public record GuestDto(string Id, string DisplayName, bool HasWon, bool IsConnected);
public record PrizeDto(string Id, string Name, bool IsUsed, bool IsCurrent);
