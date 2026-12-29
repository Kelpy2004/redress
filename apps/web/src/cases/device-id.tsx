export const DeviceId = ({ id }: { id: string }) => (
  <p className="code device-id" data-testid="device-id">
    {id.match(/.{4}/g)!.map((group, i) => (
      <span key={i}>{group}</span>
    ))}
  </p>
)
