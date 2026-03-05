using Raffle.Models;

namespace Raffle.Services;

public class RaffleService
{
    private readonly object _lock = new();
    private readonly List<Guest> _guests = [];
    private readonly List<Prize> _prizes = [];
    private Prize? _currentPrize;
    private Guest? _currentWinner;
    private bool _roundActive;

    // ── Guest management ────────────────────────────────────────────────────

    public (Guest guest, bool isNew) JoinOrReconnect(string cookieId, string name, string connectionId)
    {
        lock (_lock)
        {
            if (Guid.TryParse(cookieId, out var id))
            {
                var existing = _guests.FirstOrDefault(g => g.Id == id);
                if (existing != null)
                {
                    existing.ConnectionId = connectionId;
                    return (existing, false);
                }
            }

            var displayName = ResolveDisplayName(name);
            var guest = new Guest
            {
                Id = Guid.TryParse(cookieId, out var parsedId) ? parsedId : Guid.NewGuid(),
                Name = name,
                DisplayName = displayName,
                ConnectionId = connectionId
            };
            _guests.Add(guest);
            return (guest, true);
        }
    }

    public Guest? Disconnect(string connectionId)
    {
        lock (_lock)
        {
            var guest = _guests.FirstOrDefault(g => g.ConnectionId == connectionId);
            if (guest != null) guest.ConnectionId = null;
            return guest;
        }
    }

    // ── Game actions ────────────────────────────────────────────────────────

    public Guest? DrawWinner()
    {
        lock (_lock)
        {
            var eligible = _guests.Where(g => g.IsConnected && !g.HasWon).ToList();
            if (eligible.Count == 0) return null;

            var winner = eligible[Random.Shared.Next(eligible.Count)];
            winner.HasWon = true;
            _currentWinner = winner;
            _roundActive = false;
            if (_currentPrize != null) _currentPrize.IsUsed = true;
            return winner;
        }
    }

    public Prize? StartNewRound(string prizeId)
    {
        lock (_lock)
        {
            var prize = _prizes.FirstOrDefault(p => p.Id.ToString() == prizeId);
            if (prize == null) return null;
            _currentPrize = prize;
            _currentWinner = null;
            _roundActive = true;
            return prize;
        }
    }

    public void CompleteReset()
    {
        lock (_lock)
        {
            foreach (var g in _guests) g.HasWon = false;
            foreach (var p in _prizes) p.IsUsed = false;
            _currentWinner = null;
            _roundActive = false;
        }
    }

    // ── Prize management ────────────────────────────────────────────────────

    public Prize AddPrize(string name)
    {
        lock (_lock)
        {
            var prize = new Prize { Name = name.Trim() };
            _prizes.Add(prize);
            return prize;
        }
    }

    public bool DeletePrize(string prizeId)
    {
        lock (_lock)
        {
            var prize = _prizes.FirstOrDefault(p => p.Id.ToString() == prizeId);
            if (prize == null) return false;
            if (_currentPrize?.Id == prize.Id)
            {
                _currentPrize = null;
                _roundActive = false;
            }
            _prizes.Remove(prize);
            return true;
        }
    }

    // ── State queries ────────────────────────────────────────────────────────

    public int ConnectedCount()
    {
        lock (_lock) return _guests.Count(g => g.IsConnected);
    }

    public int EligibleCount()
    {
        lock (_lock) return _guests.Count(g => g.IsConnected && !g.HasWon);
    }

    public StateSnapshot GetGuestSnapshot(Guest guest)
    {
        lock (_lock)
        {
            return new StateSnapshot
            {
                GuestId = guest.Id.ToString(),
                DisplayName = guest.DisplayName,
                GuestCount = _guests.Count(g => g.IsConnected),
                CurrentPrizeName = _currentPrize?.Name,
                CurrentWinnerId = _currentWinner?.Id.ToString(),
                CurrentWinnerName = _currentWinner?.DisplayName,
                RoundActive = _roundActive,
                HasWon = guest.HasWon
            };
        }
    }

    public AdminStateSnapshot GetAdminSnapshot()
    {
        lock (_lock)
        {
            return new AdminStateSnapshot
            {
                GuestId = "admin",
                DisplayName = "Admin",
                GuestCount = _guests.Count(g => g.IsConnected),
                CurrentPrizeId = _currentPrize?.Id.ToString(),
                CurrentPrizeName = _currentPrize?.Name,
                CurrentWinnerId = _currentWinner?.Id.ToString(),
                CurrentWinnerName = _currentWinner?.DisplayName,
                RoundActive = _roundActive,
                EligibleCount = _guests.Count(g => g.IsConnected && !g.HasWon),
                Guests = _guests.Select(g => new GuestDto(
                    g.Id.ToString(), g.DisplayName, g.HasWon, g.IsConnected)).ToList(),
                Prizes = _prizes.Select(p => new PrizeDto(
                    p.Id.ToString(), p.Name, p.IsUsed, p.Id == _currentPrize?.Id)).ToList()
            };
        }
    }

    public List<PrizeDto> GetPrizeDtos()
    {
        lock (_lock)
        {
            return _prizes.Select(p => new PrizeDto(
                p.Id.ToString(), p.Name, p.IsUsed, p.Id == _currentPrize?.Id)).ToList();
        }
    }

    public List<GuestDto> GetGuestDtos()
    {
        lock (_lock)
        {
            return _guests.Select(g => new GuestDto(
                g.Id.ToString(), g.DisplayName, g.HasWon, g.IsConnected)).ToList();
        }
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private string ResolveDisplayName(string name)
    {
        name = name.Trim();
        var baseName = name;
        var count = _guests.Count(g => g.Name.Equals(baseName, StringComparison.OrdinalIgnoreCase));
        return count == 0 ? name : $"{name} #{count + 1}";
    }
}
